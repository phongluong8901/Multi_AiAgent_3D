/**
 * jumperRealModel.ts - Real 22-DoF Jumper Crab CAD 3D renderer synced to MuJoCo WASM + WebFsm + ONNX
 *
 * - Renders the 41 exact CAD STL visual geometries from `scene_desktop.xml`
 * - Transforms MuJoCo right-handed Z-up (+X forward, +Y left, +Z up) -> Three.js Y-up (+Z forward, +X left, +Y up)
 *   via det=+1 cyclic permutation v_three = (y_mj, z_mj, x_mj)
 * - Supports custom shell/accent skins, reactive display-visor LED strip, and `accessories3d.ts` hat anchor
 */
import * as THREE from 'three';
import { appState } from '../../core/state';
import { clearAvatarGroupSafely, registerAvatarClearHook } from '../../core/threeDispose';
import {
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
  getJumperVisualGeoms,
  initJumperRlEngine,
  isJumperRlReady,
  stepJumperRl,
  type JumperGeomRole,
  type JumperRlFrame,
} from '../../physics/jumperRlEngine';

export const JUMPER_METERS_TO_PX = 500;

interface JumperGeomMeshEntry {
  geomId: number;
  mesh: THREE.Mesh;
}

let jumperMounted = false;
let jumperMountQueued = false;
let jumperRootGroup: THREE.Group | null = null;
let jumperShellAnchor: THREE.Group | null = null;
let jumperDisplayAnchor: THREE.Group | null = null;
let jumperGeomEntries: JumperGeomMeshEntry[] = [];

const jumperShellMaterials: THREE.MeshStandardMaterial[] = [];
const jumperAccentMaterials: THREE.MeshStandardMaterial[] = [];
let visorLedMat: THREE.MeshStandardMaterial | null = null;

const tmpMat4 = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();

function permuteVerticesJumperMjToThree(src: Float32Array, scale: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 3) {
    // Cyclic right-handed (det=+1) permutation: (x_mj, y_mj, z_mj) -> (y_mj, z_mj, x_mj)
    out[i + 0] = src[i + 1] * scale;
    out[i + 1] = src[i + 2] * scale;
    out[i + 2] = src[i + 0] * scale;
  }
  return out;
}

function setJumperTransformFromMj(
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
    (pyMj - rootYMj) * JUMPER_METERS_TO_PX,
    pzMj * JUMPER_METERS_TO_PX,
    (pxMj - rootXMj) * JUMPER_METERS_TO_PX
  );

  // R_three = P * R_mj * P^T for cyclic P: (x,y,z) -> (y,z,x)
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

function setJumperTransformFromMjBodyQuat(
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
    (bodyXpos[p + 1] - rootYMj) * JUMPER_METERS_TO_PX,
    bodyXpos[p + 2] * JUMPER_METERS_TO_PX,
    (bodyXpos[p + 0] - rootXMj) * JUMPER_METERS_TO_PX
  );
  // MuJoCo quat [w, x, y, z] -> Three.js [qx, qy, qz, qw] = [y_mj, z_mj, x_mj, w_mj]
  obj.quaternion.set(
    bodyXquat[q + 2],
    bodyXquat[q + 3],
    bodyXquat[q + 1],
    bodyXquat[q + 0]
  );
}

function createMaterialForJumperGeom(
  role: JumperGeomRole,
  rgba: [number, number, number, number]
): THREE.MeshStandardMaterial {
  const baseColor = new THREE.Color(rgba[0], rgba[1], rgba[2]);

  if (role === 'shell') {
    const mat = new THREE.MeshStandardMaterial({
      color: baseColor.clone(),
      roughness: 0.28,
      metalness: 0.18,
    });
    jumperShellMaterials.push(mat);
    return mat;
  }

  if (role === 'claw' || role === 'leg') {
    // Keep red/metallic contrast from CAD while allowing accent tint on red segments
    const isRedSegment = rgba[0] > 0.6 && rgba[1] < 0.25 && rgba[2] < 0.25;
    const mat = new THREE.MeshStandardMaterial({
      color: baseColor.clone(),
      roughness: isRedSegment ? 0.34 : 0.42,
      metalness: isRedSegment ? 0.2 : 0.48,
    });
    if (isRedSegment) {
      jumperAccentMaterials.push(mat);
    }
    return mat;
  }

  if (role === 'foot') {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x2d333b),
      roughness: 0.82,
      metalness: 0.05,
    });
  }

  if (role === 'sensor') {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x111827),
      roughness: 0.18,
      metalness: 0.65,
    });
  }

  // Dark chassis / structural frame
  return new THREE.MeshStandardMaterial({
    color: rgba[0] < 0.05 && rgba[1] < 0.05 && rgba[2] < 0.05 ? new THREE.Color(0x1e2430) : baseColor,
    roughness: 0.46,
    metalness: 0.32,
  });
}

function clearJumperState() {
  jumperMounted = false;
  jumperRootGroup = null;
  jumperShellAnchor = null;
  jumperDisplayAnchor = null;
  jumperGeomEntries = [];
  jumperShellMaterials.length = 0;
  jumperAccentMaterials.length = 0;
  visorLedMat = null;
}

registerAvatarClearHook(clearJumperState);

export function isRealJumperMounted(): boolean {
  return jumperMounted && jumperRootGroup !== null && jumperGeomEntries.length > 0;
}

export function getJumperMapRigSource() {
  if (!jumperMounted || !jumperRootGroup || !jumperRootGroup.userData.poseReady || jumperGeomEntries.length === 0) {
    return null;
  }
  return {
    id: `jumper_${jumperRootGroup.uuid}`,
    entries: jumperGeomEntries,
    yawOffsetRad: 0,
  };
}

export function applyJumperSkinColors(shellHex?: string | null, accentHex?: string | null) {
  if (shellHex) {
    const col = new THREE.Color(shellHex);
    for (const m of jumperShellMaterials) {
      m.color.copy(col);
    }
  }
  if (accentHex) {
    const col = new THREE.Color(accentHex);
    for (const m of jumperAccentMaterials) {
      m.color.copy(col);
    }
  }
}

function mountJumperMeshes() {
  clearAvatarGroupSafely();
  appState.ensureHitbox();
  appState.avatarGroup.add(appState.hitBoxMesh);
  appState.currentVrm = null;
  appState.currentGlbScene = null;
  appState.currentGlbMixer = null;
  appState.builtinModelType = 'jumper';
  appState.jumperEngineStatus = 'ready';

  resetFaceCanvas();
  resetRigNodes();
  clearJumperState();

  const root = new THREE.Group();
  root.name = 'JumperRealRoot';
  root.position.y = 14;
  root.scale.setScalar(appState.modelScale);

  const hips = new THREE.Group();
  hips.name = 'JumperHipsProxy';
  root.add(hips);

  const torso = new THREE.Group();
  torso.name = 'JumperTorsoProxy';
  hips.add(torso);

  // Anchor following upper_shell_link for hats/accessories
  const head = new THREE.Group();
  head.name = 'JumperShellHeadAnchor';
  root.add(head);

  // Anchor following display_module_link for reactive status LED visor
  const displayAnchor = new THREE.Group();
  displayAnchor.name = 'JumperDisplayAnchor';
  root.add(displayAnchor);

  const visorGeo = new THREE.BoxGeometry(11, 2.8, 1.2);
  visorLedMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.1,
  });
  const visorMesh = new THREE.Mesh(visorGeo, visorLedMat);
  visorMesh.position.set(0, 0.5, 4.2);
  displayAnchor.add(visorMesh);

  // Dummy limbs for rigState compatibility
  const dummyL = new THREE.Group();
  const dummyR = new THREE.Group();
  const dummyLF = new THREE.Group();
  const dummyRF = new THREE.Group();
  const dummyLL = new THREE.Group();
  const dummyRL = new THREE.Group();
  const dummyLS = new THREE.Group();
  const dummyRS = new THREE.Group();
  const dummyLT = new THREE.Group();
  const dummyRT = new THREE.Group();
  torso.add(dummyL, dummyR, dummyLF, dummyRF, dummyLL, dummyRL, dummyLS, dummyRS, dummyLT, dummyRT);

  setRigRoot(root);
  setRigHips(hips);
  setRigTorso(torso);
  setRigHead(head);
  setRigLeftArm(dummyL);
  setRigRightArm(dummyR);
  setRigLeftForearm(dummyLF);
  setRigRightForearm(dummyRF);
  setRigLeftLeg(dummyLL);
  setRigRightLeg(dummyRL);
  setRigLeftShin(dummyLS);
  setRigRightShin(dummyRS);
  setRigLeftTwinTail(dummyLT);
  setRigRightTwinTail(dummyRT);

  const geoms = getJumperVisualGeoms();
  const entries: JumperGeomMeshEntry[] = [];

  for (const g of geoms) {
    const geom = new THREE.BufferGeometry();
    const verts = permuteVerticesJumperMjToThree(g.vertices, JUMPER_METERS_TO_PX);
    geom.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geom.setIndex(new THREE.BufferAttribute(g.indices, 1));
    geom.computeVertexNormals();

    const mat = createMaterialForJumperGeom(g.role, g.rgba);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = `JumperGeom_${g.geomName}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    entries.push({ geomId: g.geomId, mesh });
  }

  appState.avatarGroup.add(root);
  jumperRootGroup = root;
  jumperShellAnchor = head;
  jumperDisplayAnchor = displayAnchor;
  jumperGeomEntries = entries;
  jumperMounted = true;

  // Apply initial MuJoCo standing pose immediately so no frame renders collapsed at origin
  const firstFrame = stepJumperRl(0);
  if (firstFrame) {
    syncRealJumperFromRlFrame(firstFrame, 0);
  }

  reattachActiveAccessory();
  console.info(`[JumperModel] Mounted ${entries.length} real CAD STL meshes`);
}

export function createJumperCharacter() {
  appState.builtinModelType = 'jumper';

  if (isJumperRlReady()) {
    mountJumperMeshes();
    return;
  }

  appState.jumperEngineStatus = 'loading';
  clearAvatarGroupSafely();
  appState.ensureHitbox();
  appState.avatarGroup.add(appState.hitBoxMesh);
  appState.currentVrm = null;
  appState.currentGlbScene = null;
  appState.currentGlbMixer = null;
  resetFaceCanvas();
  resetRigNodes();
  clearJumperState();

  const root = new THREE.Group();
  const hips = new THREE.Group();
  const torso = new THREE.Group();
  const head = new THREE.Group();
  root.add(hips);
  hips.add(torso);
  torso.add(head);

  setRigRoot(root);
  setRigHips(hips);
  setRigTorso(torso);
  setRigHead(head);
  appState.avatarGroup.add(root);

  if (!jumperMountQueued) {
    jumperMountQueued = true;
    void initJumperRlEngine().then((ok) => {
      jumperMountQueued = false;
      if (ok && appState.builtinModelType === 'jumper' && !appState.currentVrm && !appState.currentGlbScene) {
        mountJumperMeshes();
      } else if (!ok) {
        appState.jumperEngineStatus = 'error';
      }
    });
  }
}

export function syncRealJumperFromRlFrame(frame: JumperRlFrame, elapsed: number) {
  if (!jumperMounted || jumperGeomEntries.length === 0) return;

  const { geomXpos, geomXmat, bodyXpos, bodyXquat, rootXMj, rootYMj } = frame;

  for (let i = 0; i < jumperGeomEntries.length; i++) {
    const entry = jumperGeomEntries[i];
    const pOff = entry.geomId * 3;
    const mOff = entry.geomId * 9;
    setJumperTransformFromMj(
      entry.mesh,
      geomXpos[pOff + 0],
      geomXpos[pOff + 1],
      geomXpos[pOff + 2],
      geomXmat,
      mOff,
      rootXMj,
      rootYMj
    );
  }
  if (jumperRootGroup) jumperRootGroup.userData.poseReady = true;

  if (jumperShellAnchor && frame.shellBodyId > 0) {
    setJumperTransformFromMjBodyQuat(
      jumperShellAnchor,
      frame.shellBodyId,
      bodyXpos,
      bodyXquat,
      rootXMj,
      rootYMj
    );
  }

  if (jumperDisplayAnchor && frame.displayBodyId > 0) {
    setJumperTransformFromMjBodyQuat(
      jumperDisplayAnchor,
      frame.displayBodyId,
      bodyXpos,
      bodyXquat,
      rootXMj,
      rootYMj
    );
  }

  if (visorLedMat) {
    const mode = frame.activeMode;
    let hex = 0x38bdf8; // locomotion cyan
    if (mode === 'jump') hex = 0xf59e0b;
    else if (mode.startsWith('dance_')) hex = 0xec4899;
    else if (mode.startsWith('gesture_')) hex = 0x10b981;
    else if (mode.startsWith('claw_')) hex = 0xa855f7;
    visorLedMat.color.setHex(hex);
    visorLedMat.emissive.setHex(hex);
    visorLedMat.emissiveIntensity = 1.15 + 0.35 * Math.sin(elapsed * 5.0);
  }
}

export interface DetachedJumperRivalVisuals {
  root: THREE.Group;
  entries: Array<{ geomId: number; mesh: THREE.Mesh }>;
}

/**
 * Builds a detached villain-tinted real CAD Jumper Crab 22-DoF for Territory Defense
 * driven directly from live MuJoCo ONNX locomotion frames without touching the active player rig.
 */
export function createDetachedJumperRivalVisuals(villainTint = true): DetachedJumperRivalVisuals | null {
  const geoms = getJumperVisualGeoms();
  if (!geoms || geoms.length === 0) return null;

  const root = new THREE.Group();
  root.name = 'jumper_detached_enemy';
  const entries: Array<{ geomId: number; mesh: THREE.Mesh }> = [];
  const matCache = new Map<string, THREE.MeshStandardMaterial>();

  for (const g of geoms) {
    const geom = new THREE.BufferGeometry();
    const verts = permuteVerticesJumperMjToThree(g.vertices, JUMPER_METERS_TO_PX);
    geom.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geom.setIndex(new THREE.BufferAttribute(g.indices, 1));
    geom.computeVertexNormals();

    const key = `${g.role}:${g.rgba.join(',')}`;
    let mat = matCache.get(key);
    if (!mat) {
      if (villainTint) {
        if (g.role === 'shell') {
          mat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.32, metalness: 0.38 });
        } else if (g.role === 'claw' || g.role === 'leg') {
          const isAccent = g.rgba[0] > 0.55 && g.rgba[1] < 0.25;
          mat = new THREE.MeshStandardMaterial({
            color: isAccent ? 0xe11d48 : 0x27272a,
            roughness: 0.36,
            metalness: 0.42,
          });
        } else if (g.role === 'sensor') {
          mat = new THREE.MeshStandardMaterial({
            color: 0xef4444,
            emissive: 0xef4444,
            emissiveIntensity: 0.85,
            roughness: 0.18,
            metalness: 0.45,
          });
        } else {
          mat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.3 });
        }
      } else {
        mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(g.rgba[0], g.rgba[1], g.rgba[2]),
          roughness: 0.4,
          metalness: 0.3,
        });
      }
      matCache.set(key, mat);
    }

    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = `EnemyJumper_${g.geomName}`;
    root.add(mesh);
    entries.push({ geomId: g.geomId, mesh });
  }

  return { root, entries };
}

export function updateDetachedJumperRivalVisuals(
  visuals: DetachedJumperRivalVisuals,
  frame: JumperRlFrame
): void {
  const { geomXpos, geomXmat, rootXMj, rootYMj } = frame;
  for (let i = 0; i < visuals.entries.length; i++) {
    const entry = visuals.entries[i];
    const pOff = entry.geomId * 3;
    const mOff = entry.geomId * 9;
    setJumperTransformFromMj(
      entry.mesh,
      geomXpos[pOff + 0],
      geomXpos[pOff + 1],
      geomXpos[pOff + 2],
      geomXmat,
      mOff,
      rootXMj,
      rootYMj
    );
  }
}
