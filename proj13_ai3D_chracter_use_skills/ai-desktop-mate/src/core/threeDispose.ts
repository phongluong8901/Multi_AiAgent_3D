import * as THREE from 'three';
import { appState } from './state';

/**
 * Safely dispose geometries, materials, and textures attached to a Three.js object subtree.
 * Nodes inside `exclude` (such as shared hitBoxMesh) are skipped.
 */
export function disposeObject3D(
  root: THREE.Object3D | null | undefined,
  exclude?: Set<THREE.Object3D>
): void {
  if (!root) return;
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (exclude?.has(obj)) return;
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.LineSegments ||
      obj instanceof THREE.Points ||
      obj instanceof THREE.Sprite
    ) {
      const geo = (obj as { geometry?: THREE.BufferGeometry }).geometry;
      if (geo) geos.add(geo);
      const rawMat = (obj as { material?: THREE.Material | THREE.Material[] }).material;
      if (Array.isArray(rawMat)) {
        rawMat.forEach((m) => {
          if (m) mats.add(m);
        });
      } else if (rawMat) {
        mats.add(rawMat);
      }
    }
  });

  mats.forEach((m) => {
    const matAny = m as unknown as Record<string, unknown>;
    for (const key of ['map', 'alphaMap', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap']) {
      const tx = matAny[key];
      if (tx instanceof THREE.Texture) {
        textures.add(tx);
      }
    }
  });

  textures.forEach((tx) => tx.dispose());
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

let clearHooks: Array<() => void> | undefined;

/** Register a cleanup hook invoked before avatarGroup meshes are cleared. */
export function registerAvatarClearHook(cb: () => void): void {
  const hooks = (clearHooks ??= []);
  if (!hooks.includes(cb)) {
    hooks.push(cb);
  }
}

/** Dispose previous avatar rig meshes/materials/textures before rebuilding a character model. */
export function clearAvatarGroupSafely(): void {
  const hooks = (clearHooks ??= []);
  for (const cb of hooks) {
    try {
      cb();
    } catch {
      // ignore hook errors
    }
  }
  const exclude = appState.hitBoxMesh
    ? new Set<THREE.Object3D>([appState.hitBoxMesh])
    : undefined;
  disposeObject3D(appState.avatarGroup, exclude);
  appState.avatarGroup.clear();
}
