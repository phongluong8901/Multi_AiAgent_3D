/**
 * animSpritePreview.ts - Ultra-Light 3D ONNX Sprite Sheet (.webp) Capture & Hover Preview Store
 *
 * - Captures 12 real 3D frames (144x144px, transparent alpha) directly from the live Three.js
 *   WebGLRenderer via an offscreen WebGLRenderTarget (zero extra WebGL context, zero screen flicker).
 * - Stitches frames into a single horizontal WebP sprite sheet (1728x144px, ~35-65 KB per clip)
 *   and caches blobs persistently in IndexedDB (`mate_anim_sprites_v1`).
 * - Idle cost in Library tab: 0% CPU (shows static frame 0). Hover cost: <0.5% CPU (pure CSS steps(12)).
 */
import * as THREE from 'three';
import { renderer, scene } from '../../core/scene';
import { appState } from '../../core/state';

export const SPRITE_FRAME_COUNT = 12;
const CAPTURE_FRAME_SIZE = 192;
const DB_NAME = 'mate_anim_sprites_v1';
const DB_VERSION = 2;
const STORE_NAME = 'sprites';

export interface SpritePreviewRecord {
  clipId: string;
  url: string;
  sizeBytes: number;
  frames: number;
  updatedAt: number;
}

interface StoredSpriteEntry {
  clipId: string;
  blob: Blob;
  frames: number;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
const spriteCache = new Map<string, SpritePreviewRecord>();
let hydrated = false;
let activeCaptureToken = 0;

function openSpriteDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (db.objectStoreNames.contains(STORE_NAME)) {
            db.deleteObjectStore(STORE_NAME);
          }
          db.createObjectStore(STORE_NAME, { keyPath: 'clipId' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

export async function hydrateSpritePreviews(): Promise<number> {
  if (hydrated) return spriteCache.size;
  hydrated = true;
  const db = await openSpriteDb();
  if (!db) return 0;
  return new Promise<number>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as StoredSpriteEntry[];
        for (const r of rows) {
          if (!r?.clipId || !(r.blob instanceof Blob)) continue;
          const prev = spriteCache.get(r.clipId);
          if (prev) URL.revokeObjectURL(prev.url);
          spriteCache.set(r.clipId, {
            clipId: r.clipId,
            url: URL.createObjectURL(r.blob),
            sizeBytes: r.blob.size,
            frames: r.frames || SPRITE_FRAME_COUNT,
            updatedAt: r.updatedAt || Date.now(),
          });
        }
        resolve(spriteCache.size);
      };
      req.onerror = () => resolve(spriteCache.size);
    } catch {
      resolve(spriteCache.size);
    }
  });
}

async function saveSpriteBlob(clipId: string, blob: Blob, frames: number): Promise<SpritePreviewRecord> {
  const prev = spriteCache.get(clipId);
  if (prev) URL.revokeObjectURL(prev.url);
  const rec: SpritePreviewRecord = {
    clipId,
    url: URL.createObjectURL(blob),
    sizeBytes: blob.size,
    frames,
    updatedAt: Date.now(),
  };
  spriteCache.set(clipId, rec);

  const db = await openSpriteDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put({
          clipId,
          blob,
          frames,
          updatedAt: rec.updatedAt,
        } satisfies StoredSpriteEntry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  return rec;
}

export function getSpritePreview(clipId: string): SpritePreviewRecord | null {
  return spriteCache.get(clipId) ?? null;
}

export function getSpriteCacheStats(): { count: number; totalBytes: number } {
  let totalBytes = 0;
  spriteCache.forEach((v) => {
    totalBytes += v.sizeBytes;
  });
  return { count: spriteCache.size, totalBytes };
}

export async function clearAllSpritePreviews(): Promise<void> {
  activeCaptureToken++;
  spriteCache.forEach((v) => URL.revokeObjectURL(v.url));
  spriteCache.clear();
  const db = await openSpriteDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function cancelActiveSpriteCapture(): void {
  activeCaptureToken++;
}

function computeVisibleAvatarBounds(root: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  const meshBox = new THREE.Box3();
  const visit = (obj: THREE.Object3D) => {
    if (!obj.visible) return;
    if (obj === appState.hitBoxMesh) return;
    if (obj instanceof THREE.Mesh) {
      const mat = obj.material;
      const isTransparentHelper =
        !Array.isArray(mat) &&
        mat &&
        ((mat as THREE.Material).visible === false ||
          ((mat as THREE.Material).transparent && (mat as THREE.Material).opacity <= 0.02));
      if (!isTransparentHelper && obj.geometry) {
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        if (obj.geometry.boundingBox && !obj.geometry.boundingBox.isEmpty()) {
          meshBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
          box.union(meshBox);
        }
      }
    }
    for (const child of obj.children) {
      visit(child);
    }
  };
  visit(root);
  return box;
}

/**
 * Renders a single crisp 3/4 isometric studio snapshot of `appState.avatarGroup`
 * into an offscreen 192x192 RGBA buffer without disturbing the main desktop viewport.
 */
function captureSingleAvatarFrame(
  rt: THREE.WebGLRenderTarget,
  thumbCam: THREE.PerspectiveCamera,
  pixelBuf: Uint8Array,
  frameImgData: ImageData,
  frameCtx: CanvasRenderingContext2D,
  stripCtx: CanvasRenderingContext2D,
  frameIndex: number,
  lockedBox: { center: THREE.Vector3; radius: number } | null
): { center: THREE.Vector3; radius: number } | null {
  const avatar = appState.avatarGroup;
  if (!avatar) return lockedBox;

  avatar.updateMatrixWorld(true);
  const box = computeVisibleAvatarBounds(avatar);
  if (box.isEmpty()) return lockedBox;

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Tight studio framing (~82% frame fill) ignoring invisible hitBoxMesh/helpers
  const maxDim = Math.max(size.x, size.y, size.z);
  const curRadius = Math.max(24, maxDim * 0.54);
  const framing = lockedBox
    ? {
        center: lockedBox.center.clone().lerp(center, 0.4),
        radius: Math.max(lockedBox.radius, curRadius),
      }
    : { center, radius: curRadius };

  const fovRad = THREE.MathUtils.degToRad(thumbCam.fov);
  const dist = (framing.radius / Math.sin(fovRad * 0.5)) * 0.94;

  // 3/4 isometric studio angle facing character front (+Z) and slightly elevated (+Y)
  thumbCam.position.set(
    framing.center.x + dist * 0.34,
    framing.center.y + dist * 0.16,
    framing.center.z + dist * 0.92
  );
  thumbCam.lookAt(framing.center);
  thumbCam.near = Math.max(1, dist * 0.05);
  thumbCam.far = dist * 6;
  thumbCam.updateProjectionMatrix();

  // Temporarily isolate ONLY lights + avatarGroup for this single offscreen render call
  const savedVis: Array<[THREE.Object3D, boolean]> = [];
  for (const child of scene.children) {
    if (child === avatar || (child as THREE.Light).isLight) continue;
    if (child.visible) {
      savedVis.push([child, child.visible]);
      child.visible = false;
    }
  }
  const prevAvatarVis = avatar.visible;
  avatar.visible = true;

  const prevTarget = renderer.getRenderTarget();
  const prevAutoClear = renderer.autoClear;
  const prevClearAlpha = renderer.getClearAlpha();
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);

  try {
    renderer.setRenderTarget(rt);
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    renderer.render(scene, thumbCam);
    renderer.readRenderTargetPixels(rt, 0, 0, CAPTURE_FRAME_SIZE, CAPTURE_FRAME_SIZE, pixelBuf);
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    avatar.visible = prevAvatarVis;
    for (const [obj, vis] of savedVis) {
      obj.visible = vis;
    }
  }

  // Flip WebGL bottom-up rows to Canvas top-down rows
  const dst = frameImgData.data;
  const rowBytes = CAPTURE_FRAME_SIZE * 4;
  for (let y = 0; y < CAPTURE_FRAME_SIZE; y++) {
    const srcRow = (CAPTURE_FRAME_SIZE - 1 - y) * rowBytes;
    const dstRow = y * rowBytes;
    dst.set(pixelBuf.subarray(srcRow, srcRow + rowBytes), dstRow);
  }
  frameCtx.putImageData(frameImgData, 0, 0);
  stripCtx.drawImage(
    frameCtx.canvas,
    frameIndex * CAPTURE_FRAME_SIZE,
    0,
    CAPTURE_FRAME_SIZE,
    CAPTURE_FRAME_SIZE
  );

  return framing;
}

/**
 * Captures a 12-frame WebP Sprite Sheet of the currently playing 3D animation/ONNX clip.
 */
export async function captureLiveSpriteSheetForClip(
  clipId: string,
  options?: { durationMs?: number; warmupMs?: number }
): Promise<SpritePreviewRecord | null> {
  const token = ++activeCaptureToken;
  const frames = SPRITE_FRAME_COUNT;
  const warmupMs = options?.warmupMs ?? 240;
  const durationMs = options?.durationMs ?? 1200;
  const intervalMs = Math.max(55, Math.round(durationMs / frames));

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, ms);
    });

  await sleep(warmupMs);
  if (token !== activeCaptureToken) return null;

  const rt = new THREE.WebGLRenderTarget(CAPTURE_FRAME_SIZE, CAPTURE_FRAME_SIZE, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false,
  });
  const thumbCam = new THREE.PerspectiveCamera(34, 1, 1, 4000);
  const pixelBuf = new Uint8Array(CAPTURE_FRAME_SIZE * CAPTURE_FRAME_SIZE * 4);

  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = CAPTURE_FRAME_SIZE;
  frameCanvas.height = CAPTURE_FRAME_SIZE;
  const frameCtx = frameCanvas.getContext('2d');

  const stripCanvas = document.createElement('canvas');
  stripCanvas.width = CAPTURE_FRAME_SIZE * frames;
  stripCanvas.height = CAPTURE_FRAME_SIZE;
  const stripCtx = stripCanvas.getContext('2d');

  if (!frameCtx || !stripCtx) {
    rt.dispose();
    return null;
  }

  const frameImgData = frameCtx.createImageData(CAPTURE_FRAME_SIZE, CAPTURE_FRAME_SIZE);
  let lockedBox: { center: THREE.Vector3; radius: number } | null = null;
  let capturedFrames = 0;

  try {
    for (let i = 0; i < frames; i++) {
      if (token !== activeCaptureToken) return null;
      lockedBox = captureSingleAvatarFrame(
        rt,
        thumbCam,
        pixelBuf,
        frameImgData,
        frameCtx,
        stripCtx,
        i,
        lockedBox
      );
      if (lockedBox) capturedFrames++;
      if (i + 1 < frames) {
        await sleep(intervalMs);
      }
    }
  } finally {
    rt.dispose();
  }

  if (token !== activeCaptureToken || capturedFrames < 4) return null;

  const blob = await new Promise<Blob | null>((resolve) => {
    stripCanvas.toBlob((b) => resolve(b), 'image/webp', 0.82);
  });
  if (!blob || blob.size < 200) return null;

  return saveSpriteBlob(clipId, blob, frames);
}
