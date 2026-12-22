import * as THREE from 'three';
import { appState, getDesktopFloorY } from './state';
import { isRlArena3dActive } from './rlArenaBridge';

export const scene = new THREE.Scene();
export const camera = new THREE.OrthographicCamera(0, appState.W, 0, -appState.H, -1000, 1000);
camera.position.z = 500;

const isLinuxWebKit = typeof navigator !== 'undefined' && /Linux/i.test(navigator.userAgent);

function detectSoftwareWebGl(): { isSoftware: boolean; rendererName: string } {
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const gl = (probe.getContext('webgl2') || probe.getContext('webgl')) as
      | WebGLRenderingContext
      | WebGL2RenderingContext
      | null;
    if (!gl) return { isSoftware: false, rendererName: 'unknown' };
    let rendererName = String(gl.getParameter(gl.RENDERER) || '');
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const unmasked = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (unmasked) rendererName = unmasked;
    }
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    const isSoftware =
      /llvmpipe|softpipe|swrast|swiftshader|basic render|mesa offscreen|lavapipe/i.test(
        rendererName
      );
    return { isSoftware, rendererName };
  } catch {
    return { isSoftware: false, rendererName: 'unknown' };
  }
}

const webGlProbe = detectSoftwareWebGl();
export const isSoftwareWebGL = webGlProbe.isSoftware;
export const detectedWebGlRenderer = webGlProbe.rendererName;
if (isSoftwareWebGL) {
  console.info(`[RENDER] Software WebGL detected (${detectedWebGlRenderer}) -> enabling No-GPU fast profile`);
}

export const renderer = new THREE.WebGLRenderer({
  alpha: true,
  antialias: !isSoftwareWebGL,
  stencil: false,
  precision: isSoftwareWebGL ? 'mediump' : 'highp',
  powerPreference: isLinuxWebKit && !isSoftwareWebGL ? 'high-performance' : 'low-power',
});
renderer.setSize(isSoftwareWebGL ? 320 : 512, isSoftwareWebGL ? 352 : 512);
renderer.setPixelRatio(
  isSoftwareWebGL
    ? 0.75
    : appState.ecoMode
      ? 1
      : Math.min(window.devicePixelRatio || 1, 1.25)
);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;

export interface RenderViewport {
  left: number;
  top: number;
  width: number;
  height: number;
  isFullScreen: boolean;
}

let vpLeft = 0;
let vpTop = 0;
let vpWidth = 512;
let vpHeight = 512;
let vpIsFullScreen = false;
let vpCameraSynced = false;
let compactCooldownSec = 0;
let lastAppliedTransform = '';
let lastAppliedCanvasW = 0;
let lastAppliedCanvasH = 0;
let lastAppliedDpr = 0;

export function getRenderViewport(): RenderViewport {
  return {
    left: vpLeft,
    top: vpTop,
    width: vpWidth,
    height: vpHeight,
    isFullScreen: vpIsFullScreen,
  };
}

export function markFullScreenDirty(_frames = 3) {
  compactCooldownSec = Math.max(compactCooldownSec, 0.35);
}

function applyViewportLayout(
  left: number,
  top: number,
  width: number,
  height: number,
  isFull: boolean
) {
  const screenW = Math.max(64, appState.W || 1920);
  const screenH = Math.max(64, appState.H || 1080);
  const w = Math.max(64, Math.min(screenW, Math.round(width)));
  const h = Math.max(64, Math.min(screenH, Math.round(height)));
  const l = Math.max(0, Math.min(Math.max(0, screenW - w), Math.round(left)));
  const t = Math.max(0, Math.min(Math.max(0, screenH - h), Math.round(top)));
  const largeViewport = isFull || w * h > screenW * screenH * 0.42;
  const dpr = isSoftwareWebGL
    ? (largeViewport ? 0.55 : 0.75)
    : appState.ecoMode || largeViewport
      ? 1
      : Math.min(window.devicePixelRatio || 1, 1.25);

  if (w !== lastAppliedCanvasW || h !== lastAppliedCanvasH || dpr !== lastAppliedDpr) {
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    lastAppliedCanvasW = w;
    lastAppliedCanvasH = h;
    lastAppliedDpr = dpr;
  }

  const nextTransform = `translate3d(${l}px, ${t}px, 0)`;
  if (nextTransform !== lastAppliedTransform) {
    renderer.domElement.style.transform = nextTransform;
    lastAppliedTransform = nextTransform;
  }

  if (
    !vpCameraSynced ||
    l !== vpLeft ||
    t !== vpTop ||
    w !== vpWidth ||
    h !== vpHeight
  ) {
    camera.left = l;
    camera.right = l + w;
    camera.top = -t;
    camera.bottom = -(t + h);
    camera.updateProjectionMatrix();
    vpCameraSynced = true;
  }

  vpLeft = l;
  vpTop = t;
  vpWidth = w;
  vpHeight = h;
  vpIsFullScreen = isFull;
}

export function renderSceneOptimized(
  needsFullScreen: boolean,
  delta = 1 / 60,
  extraBounds?: { minX: number; minY: number; maxX: number; maxY: number } | null
) {
  if (appState.W <= 0 || appState.H <= 0) {
    return;
  }
  if (needsFullScreen) {
    compactCooldownSec = 1.5;
    applyViewportLayout(0, 0, appState.W, appState.H, true);
    renderer.render(scene, camera);
    return;
  }
  if (compactCooldownSec > 0) {
    compactCooldownSec = Math.max(0, compactCooldownSec - delta);
    if (vpIsFullScreen) {
      applyViewportLayout(0, 0, appState.W, appState.H, true);
      renderer.render(scene, camera);
      return;
    }
  }

  const s = appState.modelScale || 1.0;
  const baseBoxW = Math.max(
    256,
    Math.min(appState.W, Math.ceil(((isSoftwareWebGL ? 320 : 460) * s) / 64) * 64)
  );
  const baseBoxH = Math.max(
    256,
    Math.min(appState.H, Math.ceil(((isSoftwareWebGL ? 352 : 480) * s) / 64) * 64)
  );
  if (isSoftwareWebGL) {
    // Keep a constant compact canvas size on software WebGL (zero setSize framebuffer reallocations);
    // glide smoothly across the screen using CSS translate3d.
    const maxSwLeft = Math.max(0, appState.W - baseBoxW);
    const maxSwTop = Math.max(0, appState.H - baseBoxH);
    const swLeft = Math.max(0, Math.min(maxSwLeft, appState.posX - baseBoxW * 0.5));
    const swTop = Math.max(0, Math.min(maxSwTop, appState.posY - baseBoxH * 0.78));
    applyViewportLayout(swLeft, swTop, baseBoxW, baseBoxH, false);
    renderer.render(scene, camera);
    return;
  }
  if (baseBoxW >= appState.W * 0.85 && baseBoxH >= appState.H * 0.85 && !extraBounds) {
    applyViewportLayout(0, 0, appState.W, appState.H, true);
    renderer.render(scene, camera);
    return;
  }

  const maxBaseLeft = Math.max(0, appState.W - baseBoxW);
  const maxBaseTop = Math.max(0, appState.H - baseBoxH);
  let nextLeft = Math.max(0, Math.min(maxBaseLeft, appState.posX - baseBoxW * 0.5));
  let nextTop = Math.max(0, Math.min(maxBaseTop, appState.posY - baseBoxH * 0.78));
  let boxW = baseBoxW;
  let boxH = baseBoxH;

  if (!extraBounds && !vpIsFullScreen && vpWidth === baseBoxW && vpHeight === baseBoxH) {
    const insideX =
      (appState.posX >= vpLeft + 150 * s || vpLeft <= 1) &&
      (appState.posX <= vpLeft + baseBoxW - 150 * s || vpLeft >= maxBaseLeft - 1);
    const insideY =
      (appState.posY >= vpTop + 310 * s || vpTop <= 1) &&
      (appState.posY <= vpTop + baseBoxH - 85 * s || vpTop >= maxBaseTop - 1);
    if (insideX && insideY) {
      nextLeft = vpLeft;
      nextTop = vpTop;
    }
  }

  if (extraBounds) {
    const uMinX = Math.max(0, Math.min(nextLeft, extraBounds.minX));
    const uMinY = Math.max(0, Math.min(nextTop, extraBounds.minY));
    const uMaxX = Math.min(appState.W, Math.max(nextLeft + baseBoxW, extraBounds.maxX));
    const uMaxY = Math.min(appState.H, Math.max(nextTop + baseBoxH, extraBounds.maxY));
    nextLeft = Math.floor(uMinX / 32) * 32;
    nextTop = Math.floor(uMinY / 32) * 32;
    boxW = Math.min(appState.W - nextLeft, Math.ceil((uMaxX - nextLeft) / 64) * 64);
    boxH = Math.min(appState.H - nextTop, Math.ceil((uMaxY - nextTop) / 64) * 64);
    boxW = Math.max(baseBoxW, Math.min(appState.W, boxW));
    boxH = Math.max(baseBoxH, Math.min(appState.H, boxH));
    nextLeft = Math.max(0, Math.min(appState.W - boxW, nextLeft));
    nextTop = Math.max(0, Math.min(appState.H - boxH, nextTop));
  }

  if (boxW >= appState.W * 0.85 && boxH >= appState.H * 0.85) {
    applyViewportLayout(0, 0, appState.W, appState.H, true);
    renderer.render(scene, camera);
    return;
  }

  applyViewportLayout(nextLeft, nextTop, boxW, boxH, false);
  renderer.render(scene, camera);
}

export function applyRendererEcoQuality() {
  if (vpIsFullScreen) {
    applyViewportLayout(0, 0, appState.W, appState.H, true);
  } else {
    applyViewportLayout(vpLeft, vpTop, vpWidth, vpHeight, false);
  }
}

let groundGroup: THREE.Group | null = null;
let groundRingMat: THREE.MeshBasicMaterial | null = null;
let groundDiscMat: THREE.MeshBasicMaterial | null = null;
const eqBars: THREE.Mesh[] = [];
let eqBarsVisible = false;

export function initScene(container: HTMLElement) {
  appState.W = window.innerWidth || 1920;
  appState.H = window.innerHeight || 1080;

  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.left = '0px';
  renderer.domElement.style.top = '0px';
  renderer.domElement.style.pointerEvents = 'none';
  renderer.domElement.style.willChange = 'transform';
  const initW = Math.max(256, Math.min(appState.W, 512));
  const initH = Math.max(256, Math.min(appState.H, 512));
  const initL = Math.max(0, Math.min(appState.W - initW, appState.posX - initW * 0.5));
  const initT = Math.max(0, Math.min(appState.H - initH, appState.posY - initH * 0.78));
  applyViewportLayout(initL, initT, initW, initH, false);

  container.appendChild(renderer.domElement);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
  keyLight.position.set(1.5, 3.0, 2.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xa5b4fc, 0.9);
  rimLight.position.set(-2.0, 1.5, -2.0);
  scene.add(rimLight);

  const ambientLight = new THREE.AmbientLight(0xffffff, 1.35);
  scene.add(ambientLight);

  // Vòng sáng & bóng đổ mềm dưới chân nhân vật
  groundGroup = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(24, 31, 32);
  groundRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.55,
  });
  const ringMesh = new THREE.Mesh(ringGeo, groundRingMat);
  ringMesh.rotation.x = -Math.PI / 2;

  const discGeo = new THREE.CircleGeometry(24, 28);
  groundDiscMat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.35,
  });
  const discMesh = new THREE.Mesh(discGeo, groundDiscMat);
  discMesh.rotation.x = -Math.PI / 2;
  discMesh.position.y = -0.5;

  groundGroup.add(discMesh, ringMesh);

  // 16 thanh Equalizer 3D phản ứng theo nhịp nhạc & gõ phím
  const barColors = [0x38bdf8, 0x818cf8, 0xf472b6, 0x34d399];
  const barGeo = new THREE.BoxGeometry(3.2, 18, 3.2);
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const barMat = new THREE.MeshBasicMaterial({
      color: barColors[i % barColors.length],
      transparent: true,
      opacity: 0.88,
    });
    const bar = new THREE.Mesh(barGeo, barMat);
    bar.position.set(Math.cos(angle) * 34, 9, Math.sin(angle) * 34);
    bar.visible = false;
    groundGroup.add(bar);
    eqBars.push(bar);
  }

  scene.add(groundGroup);

  scene.add(appState.avatarGroup);

  window.addEventListener('resize', () => {
    appState.W = window.innerWidth || 1920;
    appState.H = window.innerHeight || 1080;
    if (vpIsFullScreen) {
      applyViewportLayout(0, 0, appState.W, appState.H, true);
    } else {
      applyViewportLayout(vpLeft, vpTop, vpWidth, vpHeight, false);
    }
  });
}

const ringColorTarget = new THREE.Color();

export function updateGroundAura(elapsed: number, delta = 1 / 60) {
  if (!groundGroup || !groundRingMat || !groundDiscMat) return;

  if (appState.state === 'SWIMMING' || appState.isMapInfiltrationActive || isRlArena3dActive()) {
    groundRingMat.opacity = 0;
    groundDiscMat.opacity = 0;
    if (eqBarsVisible) {
      eqBars.forEach((b) => {
        b.visible = false;
      });
      eqBarsVisible = false;
    }
    return;
  }

  const rhythmActive = appState.rhythmIntensity > 0.05;
  if (rhythmActive) {
    eqBarsVisible = true;
    eqBars.forEach((bar, i) => {
      bar.visible = true;
      const hScale = Math.max(
        0.15,
        appState.rhythmIntensity * (0.4 + 0.6 * Math.abs(Math.sin(elapsed * 12 + i * 0.7)))
      );
      bar.scale.y = hScale;
      bar.position.y = 9 * hScale;
    });
  } else if (eqBarsVisible) {
    eqBars.forEach((bar) => {
      bar.visible = false;
    });
    eqBarsVisible = false;
  }

  const floorY = getDesktopFloorY();
  const distAboveFloor = Math.max(0, floorY - appState.posY);
  const inAir = appState.state === 'FALLING' || appState.state === 'JUMPING' || appState.state === 'DRAGGING';

  // Nếu đang ngồi trên cửa sổ thì vòng sáng nằm ngay dưới chân trên mép cửa sổ
  const auraY = appState.attachedWindowHwnd !== null ? appState.posY : inAir ? Math.min(floorY, appState.posY + Math.min(40, distAboveFloor)) : appState.posY;
  groundGroup.position.set(appState.posX, -auraY + 2, -5);

  const heightFactor = inAir ? Math.max(0.45, 1 - distAboveFloor / 500) : 1.0;
  const pulse = 1 + Math.sin(elapsed * 4) * 0.05;
  groundGroup.scale.setScalar(appState.modelScale * heightFactor * pulse);

  groundRingMat.opacity = 0.55 * heightFactor;
  groundDiscMat.opacity = 0.32 * heightFactor;

  if (appState.state === 'DANCING' || appState.state === 'HEADPAT') {
    ringColorTarget.setHex(0xf472b6);
  } else if (appState.state === 'PUSHING' || appState.state === 'PULLING') {
    ringColorTarget.setHex(0xfbbf24);
  } else if (appState.state === 'FALLING' || appState.state === 'JUMPING') {
    ringColorTarget.setHex(0xa78bfa);
  } else {
    ringColorTarget.setHex(0x38bdf8);
  }
  groundRingMat.color.lerp(ringColorTarget, Math.min(1, delta * 7.5));
}
