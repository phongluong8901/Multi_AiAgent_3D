/**
 * microduckRealModel.ts - Real MicroDuck CAD 3D renderer synced to MuJoCo WASM physics
 *
 * - Renders the exact 3D geometries compiled from `robot_groundcontact.xml` + `assets/*.stl`
 * - Transforms MuJoCo right-handed Z-up meters -> Three.js Y-up pixels via cyclic permutation
 * - Keeps 100% compatibility with `accessories3d.ts`, biological blink, and AI LED colors
 */
import * as THREE from 'three';
import { appState } from '../../core/state';
import { clearAvatarGroupSafely, registerAvatarClearHook } from '../../core/threeDispose';
import {
  duckNodes,
  resetRigNodes,
  setRigHead,
  setRigHips,
  setRigLeftArm,
  setRigLeftForearm,
  setRigLeftLeg,
  setRigLeftShin,
  setRigLeftTwinTail,
  setRigRightArm,
  setRigRightForearm,
  setRigRightLeg,
  setRigRightShin,
  setRigRightTwinTail,
  setRigRoot,
  setRigTorso,
} from '../rigState';
import { resetFaceCanvas } from '../animeIdol/animeFace';
import { reattachActiveAccessory } from '../accessories3d';
import {
  getMicroDuckNeutralPoseSnapshot,
  getMicroDuckVisualGeoms,
  isMicroDuckRlReady,
  type MicroDuckGeomRole,
  type MicroDuckRivalRlFrame,
  type MicroDuckRlFrame,
} from '../../physics/microduckRlEngine';

// Standing height in robot_groundcontact.xml is ~0.2716 m -> 580 px/m => ~157.5 px (matches classic)
export const MICRODUCK_METERS_TO_PX = 580;

interface RealGeomMeshEntry {
  geomId: number;
  mesh: THREE.Mesh;
  isLowerJaw: boolean;
}

// Jaw hinge pivot & axis in <body name="jaw_soft"> (realHeadBodyGroup) local Three.js space.
// Using the head body frame (instead of geom-local space) is critical because MuJoCo normalizes
// each STL mesh (jaw.stl and jaw_soft.stl) into its own principal-inertia frame in mesh_vert.
// In <body name="jaw_soft"> meters: hinge sits at (bx=+0.005, by=0, bz=-0.018), axis = +Y_body (left-right).
// Under permute (y, z, x) * 580: pivot = (0, -0.018*580, 0.005*580), axis = (+1, 0, 0).
// Positive rotation around +X_head swings the front beak tip (-Y_head) toward -Z_head (downward, opening the mouth).
export const REAL_JAW_PIVOT_LOCAL = new THREE.Vector3(
  0,
  -0.018 * MICRODUCK_METERS_TO_PX,
  0.005 * MICRODUCK_METERS_TO_PX
);
export const REAL_JAW_HINGE_AXIS = new THREE.Vector3(1, 0, 0);

let realMounted = false;
let realRootGroup: THREE.Group | null = null;
let realTrunkAnchor: THREE.Group | null = null;
let realHeadBodyGroup: THREE.Group | null = null;
let realMouthTipAnchor: THREE.Group | null = null;
let realLeftFootAnchor: THREE.Group | null = null;
let realRightFootAnchor: THREE.Group | null = null;
let realSoccerBallMesh: THREE.Group | null = null;
let realGeomEntries: RealGeomMeshEntry[] = [];

const shellMaterials: THREE.MeshStandardMaterial[] = [];
const accentMaterials: THREE.MeshStandardMaterial[] = [];
let eyeRingMaterial: THREE.MeshStandardMaterial | null = null;

// Eye blink state for Real MicroDuck camera shutter
let nextBlinkDelay = 2.8;
let blinkTimer = 0;
let activeBlinkProgress = -1;
let queuedSecondBlink = false;
let currentJawOpen = 0;
let realJawOverrideRad: number | null = null;

const tmpMat4 = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpJawQuat = new THREE.Quaternion();
const tmpJawPivotWorld = new THREE.Vector3();
const tmpJawAxisWorld = new THREE.Vector3();

function permuteVerticesMjToThree(src: Float32Array, scale: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 3) {
    // Cyclic permutation (x_mj, y_mj, z_mj) -> (y_mj, z_mj, x_mj) keeps right-handedness
    out[i + 0] = src[i + 1] * scale;
    out[i + 1] = src[i + 2] * scale;
    out[i + 2] = src[i + 0] * scale;
  }
  return out;
}

function setTransformFromMj(
  obj: THREE.Object3D,
  pxMj: number,
  pyMj: number,
  pzMj: number,
  r: Float64Array,
  matOffset: number,
  rootXMj: number,
  rootYMj: number
) {
  obj.position.set(
    (pyMj - rootYMj) * MICRODUCK_METERS_TO_PX,
    pzMj * MICRODUCK_METERS_TO_PX,
    (pxMj - rootXMj) * MICRODUCK_METERS_TO_PX
  );

  // R_3 = P * R_mj * P^T where P maps (x,y,z) -> (y,z,x)
  const r00 = r[matOffset + 0], r01 = r[matOffset + 1], r02 = r[matOffset + 2];
  const r10 = r[matOffset + 3], r11 = r[matOffset + 4], r12 = r[matOffset + 5];
  const r20 = r[matOffset + 6], r21 = r[matOffset + 7], r22 = r[matOffset + 8];

  tmpMat4.set(
    r11, r12, r10, 0,
    r21, r22, r20, 0,
    r01, r02, r00, 0,
    0, 0, 0, 1
  );
  tmpQuat.setFromRotationMatrix(tmpMat4);
  obj.quaternion.copy(tmpQuat);
}

function setTransformFromMjBodyQuat(
  obj: THREE.Object3D,
  bodyId: number,
  bodyXpos: Float64Array,
  bodyXquat: Float64Array,
  rootXMj: number,
  rootYMj: number
) {
  const p = bodyId * 3;
  const q = bodyId * 4;
  obj.position.set(
    (bodyXpos[p + 1] - rootYMj) * MICRODUCK_METERS_TO_PX,
    bodyXpos[p + 2] * MICRODUCK_METERS_TO_PX,
    (bodyXpos[p + 0] - rootXMj) * MICRODUCK_METERS_TO_PX
  );
  // MuJoCo quat is [w, x, y, z]; cyclic permutation to Three.js [qx, qy, qz, qw] = [qy_mj, qz_mj, qx_mj, w_mj]
  obj.quaternion.set(
    bodyXquat[q + 2],
    bodyXquat[q + 3],
    bodyXquat[q + 1],
    bodyXquat[q + 0]
  );
}

function makeMaterialForRole(
  role: MicroDuckGeomRole,
  rgba: [number, number, number, number],
  matName: string
): THREE.MeshStandardMaterial {
  const baseColor = new THREE.Color(rgba[0], rgba[1], rgba[2]);

  if (role === 'shell') {
    const bodyHex = appState.duckBodyColor || '#f4f4f6';
    const isSoft = matName.includes('jaw_soft') || matName.includes('soft_mouth');
    const tint = isSoft
      ? new THREE.Color(bodyHex).lerp(new THREE.Color('#e2e8f0'), 0.25)
      : new THREE.Color(bodyHex);
    const mat = new THREE.MeshStandardMaterial({
      color: tint,
      roughness: 0.42,
      metalness: 0.08,
    });
    mat.userData.isSoftShell = isSoft;
    shellMaterials.push(mat);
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
      roughness: isRing ? 0.28 : 0.45,
      metalness: isRing ? 0.25 : 0.08,
    });
    if (isRing) {
      eyeRingMaterial = mat;
    } else {
      accentMaterials.push(mat);
    }
    return mat;
  }

  if (role === 'servo') {
    return new THREE.MeshStandardMaterial({
      color: 0x1e2028,
      roughness: 0.5,
      metalness: 0.18,
    });
  }

  if (role === 'metal') {
    return new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.72,
    });
  }

  if (role === 'eye') {
    return new THREE.MeshStandardMaterial({
      color: 0x090d16,
      roughness: 0.12,
      metalness: 0.65,
    });
  }

  if (role === 'pcb') {
    return new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.48,
      metalness: 0.22,
    });
  }

  return new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.5,
    metalness: 0.15,
  });
}

function buildSoccerBallMesh(): THREE.Group {
  const ballGroup = new THREE.Group();
  const radiusPx = 0.035 * MICRODUCK_METERS_TO_PX; // ~20.3 px
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(radiusPx, 24, 18),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.38,
      metalness: 0.06,
    })
  );
  ballGroup.add(sphere);

  const patchMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.42,
    metalness: 0.08,
  });
  const stripe = new THREE.Mesh(
    new THREE.TorusGeometry(radiusPx * 0.96, radiusPx * 0.12, 8, 24),
    patchMat
  );
  ballGroup.add(stripe);

  const stripe2 = stripe.clone();
  stripe2.rotation.y = Math.PI / 2;
  ballGroup.add(stripe2);

  ballGroup.visible = false;
  return ballGroup;
}

function stepRealBlink(delta: number): number {
  if (appState.state === 'SLEEP') {
    activeBlinkProgress = -1;
    queuedSecondBlink = false;
    return 1;
  }

  if (activeBlinkProgress >= 0) {
    const blinkSpeed = queuedSecondBlink ? 7.8 : 6.8;
    activeBlinkProgress += delta * blinkSpeed;
    if (activeBlinkProgress >= 1) {
      if (queuedSecondBlink) {
        queuedSecondBlink = false;
        activeBlinkProgress = 0;
      } else {
        activeBlinkProgress = -1;
        nextBlinkDelay = 2.3 + Math.random() * 3.1;
        blinkTimer = 0;
      }
      return 0;
    }
    return Math.sin(activeBlinkProgress * Math.PI);
  }

  blinkTimer += delta;
  if (blinkTimer >= nextBlinkDelay) {
    activeBlinkProgress = 0;
    queuedSecondBlink = Math.random() < 0.22;
  }
  return 0;
}

// Chỉ chia sẻ tư thế. MapLibre sở hữu bản sao hình học riêng và không khởi tạo MuJoCo lần hai.
export function getMapRigSource() {
  if (!realMounted || !realRootGroup?.userData.poseReady || !appState.microduckRlMode) return null;
  return { id: realRootGroup.uuid, entries: realGeomEntries };
}

export function isRealMicroDuckMounted(): boolean {
  return realMounted && realRootGroup !== null;
}

export function disposeRealMicroDuckVisuals() {
  realMounted = false;
  realRootGroup = null;
  realTrunkAnchor = null;
  realHeadBodyGroup = null;
  realMouthTipAnchor = null;
  realLeftFootAnchor = null;
  realRightFootAnchor = null;
  realSoccerBallMesh = null;
  realGeomEntries = [];
  shellMaterials.length = 0;
  accentMaterials.length = 0;
  eyeRingMaterial = null;
  currentJawOpen = 0;
  realJawOverrideRad = null;
}

export function setRealMicroDuckJawOverride(openRad: number | null) {
  realJawOverrideRad = openRad === null ? null : THREE.MathUtils.clamp(openRad, 0, 0.56);
}

export function getRealMicroDuckMouthTipWorldPos(out: THREE.Vector3): boolean {
  if (!realMounted || !realMouthTipAnchor) return false;
  realMouthTipAnchor.updateWorldMatrix(true, false);
  realMouthTipAnchor.getWorldPosition(out);
  return true;
}

export function getRealMicroDuckFootWorldPos(
  side: 'left' | 'right',
  out: THREE.Vector3
): boolean {
  const anchor = side === 'left' ? realLeftFootAnchor : realRightFootAnchor;
  if (!realMounted || !anchor) return false;
  anchor.updateWorldMatrix(true, false);
  anchor.getWorldPosition(out);
  return true;
}

export function applyJawHingeRotation(
  mesh: THREE.Mesh,
  pivotInRoot: THREE.Vector3,
  hingeQuatInRoot: THREE.Quaternion
) {
  mesh.position.sub(pivotInRoot).applyQuaternion(hingeQuatInRoot).add(pivotInRoot);
  mesh.quaternion.premultiply(hingeQuatInRoot);
}

function stepRealJawOpen(elapsed: number, delta: number, clipBeakOpen = 0): number {
  const lipSyllable = appState.isRealAudioLipSync
    ? THREE.MathUtils.clamp(
        appState.speechAudioLevel * (0.88 + 0.22 * appState.speechFormantSharpness),
        0,
        1
      )
    : appState.speechLipSyncTimer > 0
      ? Math.max(0, Math.sin(elapsed * 16.5) * 0.65 + Math.sin(elapsed * 26.0) * 0.35)
      : 0;

  let baseTarget = 0;
  if (appState.isFileDragHovering) {
    baseTarget = 0.48 + Math.sin(elapsed * 14) * 0.05;
  } else if (appState.state === 'EATING') {
    baseTarget = 0.16 + Math.abs(Math.sin(elapsed * 14)) * 0.26;
  } else if (appState.speechLipSyncTimer > 0 || appState.isRealAudioLipSync) {
    baseTarget = appState.isRealAudioLipSync
      ? 0.03 + lipSyllable * 0.42
      : 0.05 + lipSyllable * 0.34;
  } else if (appState.state === 'ALERT' || appState.expressionMood === 'surprised') {
    baseTarget = 0.32;
  } else if (appState.expressionMood === 'happy') {
    baseTarget = 0.13 + Math.max(0, Math.sin(elapsed * 7)) * 0.07;
  } else if (appState.state === 'TIRED') {
    baseTarget = 0.10 + Math.abs(Math.sin(elapsed * 2.2)) * 0.12;
  }

  let target = realJawOverrideRad !== null ? realJawOverrideRad : Math.max(baseTarget, clipBeakOpen);
  if (realJawOverrideRad === null && appState.state === 'SLEEP' && clipBeakOpen <= 1e-4) {
    target = 0;
  }
  target = THREE.MathUtils.clamp(target, 0, 0.56);
  const smooth = Math.min(1, 1 - Math.exp(-22 * Math.max(0.001, delta)));
  currentJawOpen = THREE.MathUtils.lerp(currentJawOpen, target, smooth);
  return currentJawOpen;
}

registerAvatarClearHook(disposeRealMicroDuckVisuals);

export function applyRealMicroDuckColors(bodyColor: string, accentColor: string) {
  appState.duckBodyColor = bodyColor;
  appState.duckAccentColor = accentColor;
  const bodyCol = new THREE.Color(bodyColor);
  const softCol = new THREE.Color(bodyColor).lerp(new THREE.Color('#e2e8f0'), 0.25);
  const accCol = new THREE.Color(accentColor);

  for (const m of shellMaterials) {
    m.color.copy(m.userData.isSoftShell ? softCol : bodyCol);
    m.needsUpdate = true;
  }
  for (const m of accentMaterials) {
    m.color.copy(accCol);
    m.needsUpdate = true;
  }
}

export function createRealMicroDuckCharacter(): boolean {
  if (!isMicroDuckRlReady()) {
    return false;
  }

  disposeRealMicroDuckVisuals();
  clearAvatarGroupSafely();
  appState.ensureHitbox();
  appState.avatarGroup.add(appState.hitBoxMesh);

  appState.currentVrm = null;
  appState.currentGlbScene = null;
  appState.currentGlbMixer = null;
  appState.builtinModelType = 'microduck';

  resetFaceCanvas();
  resetRigNodes();
  setRigLeftTwinTail(null);
  setRigRightTwinTail(null);

  const root = new THREE.Group();
  root.name = 'microduck_real_root';
  root.scale.setScalar(appState.modelScale);
  realRootGroup = root;
  setRigRoot(root);

  const geoms = getMicroDuckVisualGeoms();
  const matCache = new Map<string, THREE.MeshStandardMaterial>();

  for (const desc of geoms) {
    const geo = new THREE.BufferGeometry();
    const verts = permuteVerticesMjToThree(desc.vertices, MICRODUCK_METERS_TO_PX);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(new THREE.BufferAttribute(desc.indices, 1));
    geo.computeVertexNormals();

    const cacheKey = `${desc.role}:${desc.matName}:${desc.rgba.join(',')}`;
    let mat = matCache.get(cacheKey);
    if (!mat) {
      mat = makeMaterialForRole(desc.role, desc.rgba, desc.matName);
      matCache.set(cacheKey, mat);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = desc.geomName;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const matLow = desc.matName.toLowerCase();
    if (matLow.includes('rim')) {
      geo.computeBoundingBox();
      if (geo.boundingBox) {
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        geo.boundingBox.getSize(size);
        geo.boundingBox.getCenter(center);
        const spokeMat = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          roughness: 0.25,
          metalness: 0.78,
        });
        const markerMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.55,
          roughness: 0.25,
          metalness: 0.3,
        });
        let s1Geo: THREE.BoxGeometry;
        let s2Geo: THREE.BoxGeometry;
        let dotGeo: THREE.BoxGeometry;
        const dotPos = center.clone();
        if (size.x <= size.y && size.x <= size.z) {
          const diam = Math.max(4, Math.max(size.y, size.z) * 0.84);
          const thick = size.x + 1.2;
          s1Geo = new THREE.BoxGeometry(thick, diam, 1.7);
          s2Geo = new THREE.BoxGeometry(thick, 1.7, diam);
          dotGeo = new THREE.BoxGeometry(thick + 0.6, 2.3, 2.3);
          dotPos.y += diam * 0.34;
        } else if (size.y <= size.x && size.y <= size.z) {
          const diam = Math.max(4, Math.max(size.x, size.z) * 0.84);
          const thick = size.y + 1.2;
          s1Geo = new THREE.BoxGeometry(diam, thick, 1.7);
          s2Geo = new THREE.BoxGeometry(1.7, thick, diam);
          dotGeo = new THREE.BoxGeometry(2.3, thick + 0.6, 2.3);
          dotPos.x += diam * 0.34;
        } else {
          const diam = Math.max(4, Math.max(size.x, size.y) * 0.84);
          const thick = size.z + 1.2;
          s1Geo = new THREE.BoxGeometry(diam, 1.7, thick);
          s2Geo = new THREE.BoxGeometry(1.7, diam, thick);
          dotGeo = new THREE.BoxGeometry(2.3, 2.3, thick + 0.6);
          dotPos.x += diam * 0.34;
        }
        const spoke1 = new THREE.Mesh(s1Geo, spokeMat);
        spoke1.position.copy(center);
        const spoke2 = new THREE.Mesh(s2Geo, spokeMat);
        spoke2.position.copy(center);
        const rimDot = new THREE.Mesh(dotGeo, markerMat);
        rimDot.position.copy(dotPos);
        mesh.add(spoke1, spoke2, rimDot);
      }
    }
    root.add(mesh);
    const isLowerJaw = matLow === 'jaw_material' || matLow === 'jaw_soft_material';
    realGeomEntries.push({ geomId: desc.geomId, mesh, isLowerJaw });
  }

  // Ball mesh for ball_kick skill
  const ballMesh = buildSoccerBallMesh();
  root.add(ballMesh);
  realSoccerBallMesh = ballMesh;

  // Calibrated accessory & expression anchor nodes
  const hipsAnchor = new THREE.Group();
  hipsAnchor.name = 'real_hips_anchor';
  hipsAnchor.position.set(0, 66, 0);
  root.add(hipsAnchor);
  setRigHips(hipsAnchor);

  const torsoAnchor = new THREE.Group();
  torsoAnchor.name = 'real_torso_anchor';
  // Mép sau vỏ CAD nằm ở z ≈ -27 px, sâu hơn vỏ MicroDuck thường.
  torsoAnchor.userData.packOffset = new THREE.Vector3(0, 6, -11);
  root.add(torsoAnchor);
  setRigTorso(torsoAnchor);

  const leftArmDummy = new THREE.Group();
  const rightArmDummy = new THREE.Group();
  const leftForearmDummy = new THREE.Group();
  const rightForearmDummy = new THREE.Group();
  const leftLegDummy = new THREE.Group();
  const rightLegDummy = new THREE.Group();
  torsoAnchor.add(leftArmDummy, rightArmDummy);
  leftArmDummy.add(leftForearmDummy);
  rightArmDummy.add(rightForearmDummy);
  hipsAnchor.add(leftLegDummy, rightLegDummy);
  setRigLeftArm(leftArmDummy);
  setRigRightArm(rightArmDummy);
  setRigLeftForearm(leftForearmDummy);
  setRigRightForearm(rightForearmDummy);
  setRigLeftLeg(leftLegDummy);
  setRigRightLeg(rightLegDummy);

  // Head body tracker + calibrated mount for accessories3d.ts
  const headBodyGroup = new THREE.Group();
  headBodyGroup.name = 'real_head_body';
  root.add(headBodyGroup);
  realHeadBodyGroup = headBodyGroup;

  // Exact mouth_tip site from robot_groundcontact.xml: pos=(-0.00809334, 0, -0.0777383) -> permuted (y, z, x) * 580
  const mouthTipAnchor = new THREE.Group();
  mouthTipAnchor.name = 'real_mouth_tip_anchor';
  mouthTipAnchor.position.set(0, -0.0777383 * MICRODUCK_METERS_TO_PX, -0.00809334 * MICRODUCK_METERS_TO_PX);
  headBodyGroup.add(mouthTipAnchor);
  realMouthTipAnchor = mouthTipAnchor;

  const headAccessoryMount = new THREE.Group();
  headAccessoryMount.name = 'real_head_accessory_mount';
  // Mặt trên vỏ đầu ở y ≈ 35 px trong hệ tọa độ của giá đỡ.
  headAccessoryMount.userData.rotorBaseY = 34;
  // jaw_soft local frame: +X=left, +Z=up, -Y=fwd -> rotate X +90deg to get standard (+X=left, +Y=up, +Z=fwd)
  headAccessoryMount.position.set(0, -25.0, -12.8);
  headAccessoryMount.rotation.x = Math.PI / 2;
  headBodyGroup.add(headAccessoryMount);
  setRigHead(headAccessoryMount);

  // Subtle camera shutter eyelids mounted at head_camera site inside jaw_soft
  const eyeOverlay = new THREE.Group();
  eyeOverlay.position.set(-0.06, -40.5, 9.0);
  eyeOverlay.rotation.x = Math.PI / 2;
  const shutterMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.4,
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
  headBodyGroup.add(eyeOverlay);

  duckNodes.eyelidUpper = eyelidUpper;
  duckNodes.eyelidLower = eyelidLower;
  if (eyeRingMaterial) {
    duckNodes.cameraRingMat = eyeRingMaterial;
  }

  // Calibrated upright foot sole anchors (compensates rotated MuJoCo ankle_left / ankle_right body frames
  // so foot accessories like Iron Man Boot Thrusters & Santa socks point STRAIGHT DOWN along -Y!)
  const calibrateFootHolder = (
    anchor: THREE.Group,
    holder: THREE.Group,
    footBodyId: number,
    soleMatHint: 'left' | 'right'
  ) => {
    const snap = getMicroDuckNeutralPoseSnapshot();
    if (!snap || footBodyId < 0) {
      holder.position.set(0, 0, 0);
      anchor.add(holder);
      return;
    }
    const tmpObj = new THREE.Object3D();
    setTransformFromMjBodyQuat(
      tmpObj,
      footBodyId,
      snap.bodyXpos,
      snap.bodyXquat,
      snap.rootXMj,
      snap.rootYMj
    );
    const invQ = tmpObj.quaternion.clone().invert();
    holder.quaternion.copy(invQ);

    // Find exact bottom-center of the real CAD sole/foot mesh in neutral standing pose
    const footBox = new THREE.Box3();
    let hasSoleMesh = false;
    for (const entry of realGeomEntries) {
      const desc = geoms.find((g) => g.geomId === entry.geomId);
      if (!desc) continue;
      const mn = (desc.matName || '').toLowerCase();
      const isMatch =
        soleMatHint === 'left'
          ? mn.includes('sole_left') || mn.includes('foot_left')
          : mn.includes('sole_right') || mn.includes('foot_right');
      if (!isMatch) continue;
      setTransformFromMj(
        entry.mesh,
        snap.geomXpos[entry.geomId * 3 + 0],
        snap.geomXpos[entry.geomId * 3 + 1],
        snap.geomXpos[entry.geomId * 3 + 2],
        snap.geomXmat,
        entry.geomId * 9,
        snap.rootXMj,
        snap.rootYMj
      );
      entry.mesh.updateMatrixWorld(true);
      footBox.expandByObject(entry.mesh);
      hasSoleMesh = true;
    }

    const soleBottomWorld = hasSoleMesh
      ? new THREE.Vector3(
          (footBox.min.x + footBox.max.x) * 0.5,
          footBox.min.y,
          (footBox.min.z + footBox.max.z) * 0.5
        )
      : new THREE.Vector3(tmpObj.position.x, 1.5, tmpObj.position.z + 6);

    const localOffset = soleBottomWorld.sub(tmpObj.position).applyQuaternion(invQ);
    holder.position.copy(localOffset);
    anchor.add(holder);
  };

  const neutralSnapForFeet = getMicroDuckNeutralPoseSnapshot();

  const leftFootAnchor = new THREE.Group();
  leftFootAnchor.name = 'real_left_foot_anchor';
  const leftFootHolder = new THREE.Group();
  leftFootHolder.name = 'real_left_sole_frame';
  // MuJoCo dùng +Y cho bên trái, sau đổi trục tương ứng +X của Three.js.
  leftFootHolder.userData.outsideX = 1;
  calibrateFootHolder(
    leftFootAnchor,
    leftFootHolder,
    neutralSnapForFeet ? neutralSnapForFeet.leftFootBodyId : -1,
    'left'
  );
  root.add(leftFootAnchor);
  realLeftFootAnchor = leftFootAnchor;
  setRigLeftShin(leftFootAnchor);
  duckNodes.feet.push(leftFootHolder);

  const rightFootAnchor = new THREE.Group();
  rightFootAnchor.name = 'real_right_foot_anchor';
  const rightFootHolder = new THREE.Group();
  rightFootHolder.name = 'real_right_sole_frame';
  rightFootHolder.userData.outsideX = -1;
  calibrateFootHolder(
    rightFootAnchor,
    rightFootHolder,
    neutralSnapForFeet ? neutralSnapForFeet.rightFootBodyId : -1,
    'right'
  );
  root.add(rightFootAnchor);
  realRightFootAnchor = rightFootAnchor;
  setRigRightShin(rightFootAnchor);
  duckNodes.feet.push(rightFootHolder);

  realTrunkAnchor = torsoAnchor;

  appState.avatarGroup.add(root);
  realMounted = true;

  reattachActiveAccessory();
  console.log(`[RL-PHYSICS] Mounted Real MicroDuck CAD model (${realGeomEntries.length} meshes)`);
  return true;
}

export function updateRealMicroDuckVisuals(
  frame: MicroDuckRlFrame,
  elapsed: number,
  delta: number,
  overlayBeakOpen = 0,
  hideEmbeddedBall = false
) {
  if (!realMounted || !realRootGroup) return;

  realRootGroup.userData.poseReady = true;
  realRootGroup.scale.setScalar(appState.modelScale);

  const { rootXMj, rootYMj, geomXpos, geomXmat, bodyXpos, bodyXquat } = frame;
  const jawOpenRad = stepRealJawOpen(elapsed, delta, overlayBeakOpen);

  // Sync head body group FIRST so jaw hinge pivot & axis share the exact head body frame
  let hasHeadHinge = false;
  if (realHeadBodyGroup && frame.headBodyId >= 0) {
    setTransformFromMjBodyQuat(
      realHeadBodyGroup,
      frame.headBodyId,
      bodyXpos,
      bodyXquat,
      rootXMj,
      rootYMj
    );
    if (jawOpenRad > 1e-4) {
      tmpJawPivotWorld
        .copy(REAL_JAW_PIVOT_LOCAL)
        .applyQuaternion(realHeadBodyGroup.quaternion)
        .add(realHeadBodyGroup.position);
      tmpJawAxisWorld
        .copy(REAL_JAW_HINGE_AXIS)
        .applyQuaternion(realHeadBodyGroup.quaternion)
        .normalize();
      tmpJawQuat.setFromAxisAngle(tmpJawAxisWorld, jawOpenRad);
      hasHeadHinge = true;
    }
  }

  // Sync all 70 visual STL meshes directly from MuJoCo world geom transforms
  for (let i = 0; i < realGeomEntries.length; i++) {
    const entry = realGeomEntries[i];
    const g = entry.geomId;
    setTransformFromMj(
      entry.mesh,
      geomXpos[g * 3 + 0],
      geomXpos[g * 3 + 1],
      geomXpos[g * 3 + 2],
      geomXmat,
      g * 9,
      rootXMj,
      rootYMj
    );
    if (entry.isLowerJaw && hasHeadHinge) {
      applyJawHingeRotation(entry.mesh, tmpJawPivotWorld, tmpJawQuat);
    }
  }

  // Sync ball mesh during standalone desktop ball_kick (in 3D Arena mode, arenaGroup renders the world-fixed ball with zero lag/jitter)
  if (realSoccerBallMesh) {
    const showEmbedded = frame.ballVisible && !hideEmbeddedBall;
    realSoccerBallMesh.visible = showEmbedded;
    if (showEmbedded && frame.ballBodyId >= 0) {
      setTransformFromMjBodyQuat(
        realSoccerBallMesh,
        frame.ballBodyId,
        bodyXpos,
        bodyXquat,
        rootXMj,
        rootYMj
      );
    }
  }

  // Sync accessory & expression anchors
  if (realTrunkAnchor && frame.trunkBodyId >= 0) {
    setTransformFromMjBodyQuat(
      realTrunkAnchor,
      frame.trunkBodyId,
      bodyXpos,
      bodyXquat,
      rootXMj,
      rootYMj
    );
  }
  if (realLeftFootAnchor && frame.leftFootBodyId >= 0) {
    setTransformFromMjBodyQuat(
      realLeftFootAnchor,
      frame.leftFootBodyId,
      bodyXpos,
      bodyXquat,
      rootXMj,
      rootYMj
    );
  }
  if (realRightFootAnchor && frame.rightFootBodyId >= 0) {
    setTransformFromMjBodyQuat(
      realRightFootAnchor,
      frame.rightFootBodyId,
      bodyXpos,
      bodyXquat,
      rootXMj,
      rootYMj
    );
  }

  // Biological camera eye blink & LED mood color
  const blinkAmt = stepRealBlink(delta);
  if (duckNodes.eyelidUpper && duckNodes.eyelidLower) {
    const upperTarget = THREE.MathUtils.lerp(-1.48, -0.02, blinkAmt);
    const lowerTarget = THREE.MathUtils.lerp(1.48, 0.02, blinkAmt);
    duckNodes.eyelidUpper.rotation.x = THREE.MathUtils.lerp(
      duckNodes.eyelidUpper.rotation.x,
      upperTarget,
      Math.min(1, delta * 24)
    );
    duckNodes.eyelidLower.rotation.x = THREE.MathUtils.lerp(
      duckNodes.eyelidLower.rotation.x,
      lowerTarget,
      Math.min(1, delta * 24)
    );
  }

  if (eyeRingMaterial) {
    let targetRingHex = 0xf59e0b;
    if (appState.isChatting) {
      targetRingHex = 0x38bdf8;
    } else if (appState.state === 'SCANNING' || appState.state === 'RADAR' || appState.state === 'AIR_SWIMMING') {
      targetRingHex = 0x22d3ee;
    } else if (appState.state === 'ALERT') {
      targetRingHex = 0xef4444;
    } else if (appState.state === 'SLEEP') {
      targetRingHex = 0x475569;
    } else if (appState.rhythmIntensity > 0.2) {
      targetRingHex = Math.sin(elapsed * 8) > 0 ? 0xf472b6 : 0x22d3ee;
    } else if (appState.expressionMood === 'happy') {
      targetRingHex = 0x34d399;
    }
    eyeRingMaterial.color.lerp(new THREE.Color(targetRingHex), Math.min(1, delta * 8));
    eyeRingMaterial.emissive.copy(eyeRingMaterial.color);
    eyeRingMaterial.emissiveIntensity = appState.state === 'SLEEP' ? 0.05 : 0.25;
  }
}

function makeMaterialForRoleDetached(
  role: MicroDuckGeomRole,
  rgba: [number, number, number, number],
  matName: string
): THREE.MeshStandardMaterial {
  const baseColor = new THREE.Color(rgba[0], rgba[1], rgba[2]);
  if (role === 'shell') {
    const bodyHex = appState.duckBodyColor || '#f4f4f6';
    const isSoft = matName.includes('jaw_soft') || matName.includes('soft_mouth');
    const tint = isSoft
      ? new THREE.Color(bodyHex).lerp(new THREE.Color('#e2e8f0'), 0.25)
      : new THREE.Color(bodyHex);
    return new THREE.MeshStandardMaterial({
      color: tint,
      roughness: 0.42,
      metalness: 0.08,
    });
  }
  if (role === 'accent') {
    const accentHex = appState.duckAccentColor || '#f97316';
    const isRing = matName.includes('noenoeil');
    const col = isRing ? new THREE.Color(0xf59e0b) : new THREE.Color(accentHex);
    return new THREE.MeshStandardMaterial({
      color: col,
      emissive: isRing ? new THREE.Color(0xf59e0b) : new THREE.Color(0x000000),
      emissiveIntensity: isRing ? 0.28 : 0,
      roughness: isRing ? 0.28 : 0.45,
      metalness: isRing ? 0.25 : 0.08,
    });
  }
  if (role === 'servo') {
    return new THREE.MeshStandardMaterial({ color: 0x1e2028, roughness: 0.5, metalness: 0.18 });
  }
  if (role === 'metal') {
    return new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.72 });
  }
  if (role === 'eye') {
    return new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.12, metalness: 0.65 });
  }
  if (role === 'pcb') {
    return new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.48, metalness: 0.22 });
  }
  return new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.5, metalness: 0.15 });
}

export interface RealMicroDuckRivalVisuals {
  root: THREE.Group;
  entries: Array<{ geomId: number; mesh: THREE.Mesh }>;
}

/**
 * Builds the exact 70-mesh Real CAD STL MicroDuck for Duck #2 in 1v1 Soccer,
 * driven 1:1 from its own real MuJoCo `rivalMjData` physics transforms (zero fake gait!).
 */
export function createRealMicroDuckRivalVisuals(villainTint = false): RealMicroDuckRivalVisuals | null {
  const geoms = getMicroDuckVisualGeoms();
  if (!geoms || geoms.length === 0) return null;

  const root = new THREE.Group();
  root.name = 'microduck_real_rival_mujoco';
  const entries: Array<{ geomId: number; mesh: THREE.Mesh }> = [];
  const matCache = new Map<string, THREE.MeshStandardMaterial>();

  for (const desc of geoms) {
    const geo = new THREE.BufferGeometry();
    const verts = permuteVerticesMjToThree(desc.vertices, MICRODUCK_METERS_TO_PX);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(new THREE.BufferAttribute(desc.indices, 1));
    geo.computeVertexNormals();

    const cacheKey = `${desc.role}:${desc.matName}:${desc.rgba.join(',')}`;
    let mat = matCache.get(cacheKey);
    if (!mat) {
      mat = makeMaterialForRoleDetached(desc.role, desc.rgba, desc.matName);
      if (villainTint) {
        if (desc.role === 'shell') {
          mat.color.setHex(0x27272a);
        } else if (desc.role === 'accent') {
          mat.color.setHex(0xef4444);
          if (desc.matName.toLowerCase().includes('noenoeil')) {
            mat.emissive.setHex(0xef4444);
            mat.emissiveIntensity = 0.85;
          }
        }
      }
      matCache.set(cacheKey, mat);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = desc.geomName;
    root.add(mesh);
    entries.push({ geomId: desc.geomId, mesh });
  }

  return { root, entries };
}

/**
 * Syncs every CAD STL mesh of Duck #2 directly from its live MuJoCo physics frame.
 * Set `centered = true` to anchor the mesh at local (0,0) while keeping full ONNX leg/body articulation.
 */
export function updateRealMicroDuckRivalVisuals(
  visuals: RealMicroDuckRivalVisuals,
  rivalFrame: MicroDuckRivalRlFrame,
  centered = false
) {
  const { geomXpos, geomXmat } = rivalFrame;
  const rx = centered ? rivalFrame.rootXMj : 0;
  const ry = centered ? rivalFrame.rootYMj : 0;
  for (let i = 0; i < visuals.entries.length; i++) {
    const entry = visuals.entries[i];
    const g = entry.geomId;
    setTransformFromMj(
      entry.mesh,
      geomXpos[g * 3 + 0],
      geomXpos[g * 3 + 1],
      geomXpos[g * 3 + 2],
      geomXmat,
      g * 9,
      rx,
      ry
    );
  }
}
