/**
 * orionRealModel.ts - Real Orion Quadruped CAD 3D renderer synced to MuJoCo WASM + 3-DOF IK physics
 *
 * - Renders the 16 exact CAD STL geometries compiled from `orion_scene.xml` + `meshes/*.STL`
 * - Transforms MuJoCo right-handed Z-up (+Y forward, +X right) -> Three.js Y-up (+Z forward, +X left)
 *   via det=+1 permutation v_three = (-x_mj, z_mj, y_mj)
 * - Keeps full compatibility with `accessories3d.ts`, custom skin colors, and LiDAR / camera telemetry LEDs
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
  getOrionVisualGeoms,
  initOrionIkEngine,
  isOrionIkReady,
  type OrionGeomRole,
  type OrionPhysicsFrame,
} from '../../physics/orionIkEngine';

export const ORION_METERS_TO_PX = 420;

interface OrionGeomMeshEntry {
  geomId: number;
  mesh: THREE.Mesh;
}

let orionMounted = false;
let orionMountQueued = false;
let orionRootGroup: THREE.Group | null = null;
let orionChassisAnchor: THREE.Group | null = null;
let orionLidarAnchor: THREE.Group | null = null;
let orionGeomEntries: OrionGeomMeshEntry[] = [];

const orionShellMaterials: THREE.MeshStandardMaterial[] = [];
const orionAccentMaterials: THREE.MeshStandardMaterial[] = [];
let lidarGlowRing: THREE.Mesh | null = null;
let lidarGlowMat: THREE.MeshStandardMaterial | null = null;
let camLedMat: THREE.MeshStandardMaterial | null = null;

const tmpMat4 = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();

function permuteVerticesOrionMjToThree(src: Float32Array, scale: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 3) {
    // Right-handed (det=+1) permutation: (x_mj, y_mj, z_mj) -> (-x_mj, z_mj, y_mj)
    out[i + 0] = -src[i + 0] * scale;
    out[i + 1] = src[i + 2] * scale;
    out[i + 2] = src[i + 1] * scale;
  }
  return out;
}

function setOrionTransformFromMj(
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
    -(pxMj - rootXMj) * ORION_METERS_TO_PX,
    pzMj * ORION_METERS_TO_PX,
    (pyMj - rootYMj) * ORION_METERS_TO_PX
  );

  // R_three = P * R_mj * P^T for P = [[-1,0,0],[0,0,1],[0,1,0]]
  const r00 = r[matOffset + 0], r01 = r[matOffset + 1], r02 = r[matOffset + 2];
  const r10 = r[matOffset + 3], r11 = r[matOffset + 4], r12 = r[matOffset + 5];
  const r20 = r[matOffset + 6], r21 = r[matOffset + 7], r22 = r[matOffset + 8];

  tmpMat4.set(
    r00, -r02, -r01, 0,
    -r20, r22, r21, 0,
    -r10, r12, r11, 0,
    0, 0, 0, 1
  );
  tmpQuat.setFromRotationMatrix(tmpMat4);
  obj.quaternion.copy(tmpQuat);
}

function setOrionTransformFromMjBodyQuat(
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
    -(bodyXpos[p + 0] - rootXMj) * ORION_METERS_TO_PX,
    bodyXpos[p + 2] * ORION_METERS_TO_PX,
    (bodyXpos[p + 1] - rootYMj) * ORION_METERS_TO_PX
  );
  // MuJoCo quat [w, x, y, z] -> Three.js [qx, qy, qz, qw] = [-x_mj, z_mj, y_mj, w_mj]
  obj.quaternion.set(
    -bodyXquat[q + 1],
    bodyXquat[q + 3],
    bodyXquat[q + 2],
    bodyXquat[q + 0]
  );
}

function makeOrionMaterialForRole(role: OrionGeomRole): THREE.MeshStandardMaterial {
  if (role === 'chassis') {
    const bodyHex = appState.duckBodyColor || '#cbd5e1';
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(bodyHex),
      roughness: 0.36,
      metalness: 0.25,
    });
    orionShellMaterials.push(mat);
    return mat;
  }

  if (role === 'hip' || role === 'thigh') {
    const accentHex = appState.duckAccentColor || '#0ea5e9';
    const col = new THREE.Color(accentHex);
    if (role === 'hip') {
      col.lerp(new THREE.Color('#1e293b'), 0.28);
    }
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      roughness: 0.38,
      metalness: 0.22,
    });
    mat.userData.isDarkHip = role === 'hip';
    orionAccentMaterials.push(mat);
    return mat;
  }

  if (role === 'calf') {
    return new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.35,
    });
  }

  if (role === 'lidar') {
    return new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.34,
      metalness: 0.42,
    });
  }

  if (role === 'camera') {
    return new THREE.MeshStandardMaterial({
      color: 0x0b1120,
      roughness: 0.14,
      metalness: 0.68,
    });
  }

  return new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.45,
    metalness: 0.2,
  });
}

export function isRealOrionMounted(): boolean {
  return orionMounted && orionRootGroup !== null;
}

export function getOrionMapRigSource() {
  if (!orionMounted || !orionRootGroup || !orionRootGroup.userData.poseReady || orionGeomEntries.length === 0) {
    return null;
  }
  return {
    id: `orion_${orionRootGroup.uuid}`,
    entries: orionGeomEntries,
    yawOffsetRad: Math.PI / 2,
  };
}

export function disposeRealOrionVisuals() {
  orionMounted = false;
  orionRootGroup = null;
  orionChassisAnchor = null;
  orionLidarAnchor = null;
  orionGeomEntries = [];
  orionShellMaterials.length = 0;
  orionAccentMaterials.length = 0;
  lidarGlowRing = null;
  lidarGlowMat = null;
  camLedMat = null;
}

registerAvatarClearHook(disposeRealOrionVisuals);

export function applyRealOrionColors(bodyColor: string, accentColor: string) {
  appState.duckBodyColor = bodyColor;
  appState.duckAccentColor = accentColor;
  const bodyCol = new THREE.Color(bodyColor);
  const accCol = new THREE.Color(accentColor);
  const darkHipCol = new THREE.Color(accentColor).lerp(new THREE.Color('#1e293b'), 0.28);

  for (const m of orionShellMaterials) {
    m.color.copy(bodyCol);
    m.needsUpdate = true;
  }
  for (const m of orionAccentMaterials) {
    m.color.copy(m.userData.isDarkHip ? darkHipCol : accCol);
    m.needsUpdate = true;
  }
}

function mountOrionVisualsNow(): boolean {
  if (!isOrionIkReady()) return false;

  disposeRealOrionVisuals();
  clearAvatarGroupSafely();
  appState.ensureHitbox();
  appState.avatarGroup.add(appState.hitBoxMesh);

  appState.currentVrm = null;
  appState.currentGlbScene = null;
  appState.currentGlbMixer = null;
  appState.builtinModelType = 'orion';
  appState.orionEngineStatus = 'ready';

  resetFaceCanvas();
  resetRigNodes();
  setRigLeftTwinTail(null);
  setRigRightTwinTail(null);

  const root = new THREE.Group();
  root.name = 'orion_real_root';
  root.scale.setScalar(appState.modelScale);
  orionRootGroup = root;
  setRigRoot(root);

  const geoms = getOrionVisualGeoms();
  const matCache = new Map<OrionGeomRole, THREE.MeshStandardMaterial>();

  for (const desc of geoms) {
    const geo = new THREE.BufferGeometry();
    const verts = permuteVerticesOrionMjToThree(desc.vertices, ORION_METERS_TO_PX);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(new THREE.BufferAttribute(desc.indices, 1));
    geo.computeVertexNormals();

    let mat = matCache.get(desc.role);
    if (!mat) {
      mat = makeOrionMaterialForRole(desc.role);
      matCache.set(desc.role, mat);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = desc.geomName;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    root.add(mesh);
    orionGeomEntries.push({ geomId: desc.geomId, mesh });
  }

  // Calibrated structural & accessory anchors synced with chassis_link
  const hipsAnchor = new THREE.Group();
  hipsAnchor.name = 'orion_hips_anchor';
  hipsAnchor.position.set(0, 48, 0);
  root.add(hipsAnchor);
  setRigHips(hipsAnchor);

  const chassisAnchor = new THREE.Group();
  chassisAnchor.name = 'orion_chassis_anchor';
  root.add(chassisAnchor);
  orionChassisAnchor = chassisAnchor;
  setRigTorso(chassisAnchor);

  const leftArmDummy = new THREE.Group();
  const rightArmDummy = new THREE.Group();
  const leftForearmDummy = new THREE.Group();
  const rightForearmDummy = new THREE.Group();
  const leftLegDummy = new THREE.Group();
  const rightLegDummy = new THREE.Group();
  const leftShinDummy = new THREE.Group();
  const rightShinDummy = new THREE.Group();
  chassisAnchor.add(leftArmDummy, rightArmDummy);
  leftArmDummy.add(leftForearmDummy);
  rightArmDummy.add(rightForearmDummy);
  hipsAnchor.add(leftLegDummy, rightLegDummy);
  leftLegDummy.add(leftShinDummy);
  rightLegDummy.add(rightShinDummy);
  setRigLeftArm(leftArmDummy);
  setRigRightArm(rightArmDummy);
  setRigLeftForearm(leftForearmDummy);
  setRigRightForearm(rightForearmDummy);
  setRigLeftLeg(leftLegDummy);
  setRigRightLeg(rightLegDummy);
  setRigLeftShin(leftShinDummy);
  setRigRightShin(rightShinDummy);

  // Accessory mount above front camera deck of Orion chassis
  // chassis_link center x=-0.095*420 (-39.9px), front camera z~-0.02*420 (-8.4px), top y~0.115*420 (48.3px)
  const headMount = new THREE.Group();
  headMount.name = 'orion_head_accessory_mount';
  headMount.position.set(-0.095 * ORION_METERS_TO_PX, 0.118 * ORION_METERS_TO_PX, -0.02 * ORION_METERS_TO_PX);
  chassisAnchor.add(headMount);
  setRigHead(headMount);

  // Stereo front optical camera LED dots on left/right camera mounts
  camLedMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 0.75,
    roughness: 0.2,
    metalness: 0.3,
  });
  const camGeo = new THREE.SphereGeometry(2.6, 12, 10);
  const leftEyeDot = new THREE.Mesh(camGeo, camLedMat);
  leftEyeDot.position.set(-0.06515 * ORION_METERS_TO_PX, 0.09735 * ORION_METERS_TO_PX, -0.002 * ORION_METERS_TO_PX);
  const rightEyeDot = new THREE.Mesh(camGeo, camLedMat);
  rightEyeDot.position.set(-0.12525 * ORION_METERS_TO_PX, 0.09735 * ORION_METERS_TO_PX, -0.002 * ORION_METERS_TO_PX);
  chassisAnchor.add(leftEyeDot, rightEyeDot);
  duckNodes.cameraRingMat = camLedMat;

  // Spinning LiDAR cyan telemetry scan ring
  const lidarAnchor = new THREE.Group();
  lidarAnchor.name = 'orion_lidar_anchor';
  root.add(lidarAnchor);
  orionLidarAnchor = lidarAnchor;

  lidarGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: new THREE.Color(0x22d3ee),
    emissiveIntensity: 0.6,
    roughness: 0.25,
    metalness: 0.35,
  });
  lidarGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.029 * ORION_METERS_TO_PX, 1.4, 8, 28, Math.PI * 1.45),
    lidarGlowMat
  );
  lidarGlowRing.rotation.x = Math.PI / 2;
  lidarGlowRing.position.set(0, 0.011 * ORION_METERS_TO_PX, 0);
  lidarAnchor.add(lidarGlowRing);

  appState.avatarGroup.add(root);
  orionMounted = true;

  reattachActiveAccessory();
  console.log(`[ORION-IK] Mounted Orion CAD model (${orionGeomEntries.length} meshes)`);
  return true;
}

/**
 * Switches the active character to Orion Quadruped (MuJoCo WASM + 3-DOF Leg IK).
 * If Orion assets / WASM are still loading, initializes cleanly and mounts automatically.
 */
export function createOrionCharacter(): boolean {
  appState.builtinModelType = 'orion';
  if (isOrionIkReady()) {
    return mountOrionVisualsNow();
  }

  if (appState.orionEngineStatus !== 'loading') {
    appState.orionEngineStatus = 'loading';
  }

  // Ensure avatar group isn't left holding an unrelated model while initializing
  clearAvatarGroupSafely();
  appState.ensureHitbox();
  appState.avatarGroup.add(appState.hitBoxMesh);
  appState.currentVrm = null;
  appState.currentGlbScene = null;
  appState.currentGlbMixer = null;

  if (!orionMountQueued) {
    orionMountQueued = true;
    void initOrionIkEngine()
      .then((ok) => {
        orionMountQueued = false;
        if (!ok) {
          appState.orionEngineStatus = 'error';
          return;
        }
        appState.orionEngineStatus = 'ready';
        if (
          appState.builtinModelType === 'orion' &&
          !appState.currentVrm &&
          !appState.currentGlbScene &&
          !orionMounted
        ) {
          mountOrionVisualsNow();
          window.dispatchEvent(new CustomEvent('orion-ik-ready'));
        }
      })
      .catch((err) => {
        orionMountQueued = false;
        appState.orionEngineStatus = 'error';
        console.error('[ORION-IK] Mount error:', err);
      });
  }
  return true;
}

export function updateRealOrionVisuals(
  frame: OrionPhysicsFrame,
  elapsed: number,
  delta: number
) {
  if (!orionMounted || !orionRootGroup) return;

  orionRootGroup.scale.setScalar(appState.modelScale);

  const { rootXMj, rootYMj, geomXpos, geomXmat, bodyXpos, bodyXquat } = frame;

  for (let i = 0; i < orionGeomEntries.length; i++) {
    const entry = orionGeomEntries[i];
    const g = entry.geomId;
    setOrionTransformFromMj(
      entry.mesh,
      geomXpos[g * 3 + 0],
      geomXpos[g * 3 + 1],
      geomXpos[g * 3 + 2],
      geomXmat,
      g * 9,
      rootXMj,
      rootYMj
    );
  }
  orionRootGroup.userData.poseReady = true;

  if (orionChassisAnchor && frame.chassisBodyId >= 0) {
    setOrionTransformFromMjBodyQuat(
      orionChassisAnchor,
      frame.chassisBodyId,
      bodyXpos,
      bodyXquat,
      rootXMj,
      rootYMj
    );
  }

  if (orionLidarAnchor && frame.lidarBodyId >= 0) {
    setOrionTransformFromMjBodyQuat(
      orionLidarAnchor,
      frame.lidarBodyId,
      bodyXpos,
      bodyXquat,
      rootXMj,
      rootYMj
    );
  }

  if (lidarGlowRing) {
    lidarGlowRing.rotation.z = frame.lidarSpinPhase;
  }

  // Telemetry glow colors aligned with companion state
  let targetHex = 0x38bdf8;
  let intensity = 0.65;
  if (appState.state === 'SLEEP') {
    targetHex = 0x334155;
    intensity = 0.08;
  } else if (appState.state === 'ALERT' || frame.isFallenOrRecovering) {
    targetHex = 0xef4444;
    intensity = 0.9;
  } else if (appState.state === 'RADAR' || appState.state === 'SCANNING') {
    targetHex = 0x22d3ee;
    intensity = 1.15;
  } else if (appState.rhythmIntensity > 0.2 || appState.state === 'DANCING') {
    targetHex = Math.sin(elapsed * 8) > 0 ? 0xf472b6 : 0x22d3ee;
    intensity = 0.95;
  } else if (appState.expressionMood === 'happy') {
    targetHex = 0x34d399;
    intensity = 0.85;
  }

  const targetCol = new THREE.Color(targetHex);
  const lerpAlpha = Math.min(1, delta * 8);
  if (lidarGlowMat) {
    lidarGlowMat.color.lerp(targetCol, lerpAlpha);
    lidarGlowMat.emissive.copy(lidarGlowMat.color);
    lidarGlowMat.emissiveIntensity = intensity;
  }
  if (camLedMat) {
    camLedMat.color.lerp(targetCol, lerpAlpha);
    camLedMat.emissive.copy(camLedMat.color);
    camLedMat.emissiveIntensity = appState.state === 'SLEEP' ? 0.05 : intensity * 0.85;
  }
}

export interface DetachedOrionRivalVisuals {
  root: THREE.Group;
  entries: Array<{ geomId: number; mesh: THREE.Mesh }>;
}

/**
 * Builds a detached villain-tinted real CAD Orion Robot Dog for Territory Defense
 * driven directly from live MuJoCo 3-DOF Leg IK frames without touching the active player rig.
 */
export function createDetachedOrionRivalVisuals(villainTint = true): DetachedOrionRivalVisuals | null {
  const geoms = getOrionVisualGeoms();
  if (!geoms || geoms.length === 0) return null;

  const root = new THREE.Group();
  root.name = 'orion_detached_enemy';
  const entries: Array<{ geomId: number; mesh: THREE.Mesh }> = [];
  const matCache = new Map<string, THREE.MeshStandardMaterial>();

  for (const desc of geoms) {
    const geo = new THREE.BufferGeometry();
    const verts = permuteVerticesOrionMjToThree(desc.vertices, ORION_METERS_TO_PX);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(new THREE.BufferAttribute(desc.indices, 1));
    geo.computeVertexNormals();

    let mat = matCache.get(desc.role);
    if (!mat) {
      if (villainTint) {
        if (desc.role === 'chassis') {
          mat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.35 });
        } else if (desc.role === 'hip' || desc.role === 'thigh') {
          mat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.36, metalness: 0.28 });
        } else if (desc.role === 'lidar' || desc.role === 'camera') {
          mat = new THREE.MeshStandardMaterial({
            color: 0xef4444,
            emissive: 0xef4444,
            emissiveIntensity: 0.75,
            roughness: 0.2,
            metalness: 0.4,
          });
        } else {
          mat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.44, metalness: 0.4 });
        }
      } else {
        mat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.25 });
      }
      matCache.set(desc.role, mat);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = desc.geomName;
    root.add(mesh);
    entries.push({ geomId: desc.geomId, mesh });
  }

  return { root, entries };
}

export function updateDetachedOrionRivalVisuals(
  visuals: DetachedOrionRivalVisuals,
  frame: OrionPhysicsFrame
): void {
  const { rootXMj, rootYMj, geomXpos, geomXmat } = frame;
  for (let i = 0; i < visuals.entries.length; i++) {
    const entry = visuals.entries[i];
    const g = entry.geomId;
    setOrionTransformFromMj(
      entry.mesh,
      geomXpos[g * 3 + 0],
      geomXpos[g * 3 + 1],
      geomXpos[g * 3 + 2],
      geomXmat,
      g * 9,
      rootXMj,
      rootYMj
    );
  }
}
