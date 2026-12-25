/**
 * snowIconRenderer.ts - Live Progressive Snow-Covered Voxel MicroDuck Icon
 *
 * Mirrors the exact 4-1-1-1-1 snow accumulation curve from weather3d.ts onto:
 *  1. The collapsed floating companion dock button (#dock-voxel-duck-canvas)
 *  2. The Windows System Tray icon ("duck-main-tray") & Window Taskbar icon (via Tauri command)
 *  3. The document <link rel="icon"> favicon
 */
import { invoke } from '@tauri-apps/api/core';

const ICON_SIZE = 128;
const VOXEL_ICON_URL = '/duck-voxel-icon.png?v=6';

let baseImage: HTMLImageElement | null = null;
let baseImageReady = false;
let offscreenCanvas: HTMLCanvasElement | null = null;
let offscreenCtx: CanvasRenderingContext2D | null = null;

let currentSnowPct = 0;
let currentIsSnowing = false;
let lastRenderedSig = '';
let lastTraySyncSig = '';
let lastTraySyncMs = 0;
let initialized = false;

function ensureOffscreen(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!offscreenCanvas) {
    offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = ICON_SIZE;
    offscreenCanvas.height = ICON_SIZE;
    offscreenCtx = offscreenCanvas.getContext('2d', { willReadFrequently: true });
  }
  return offscreenCtx;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

/**
 * Draws the voxel MicroDuck icon with progressive 4-1-1-1-1 snow accumulation:
 *  - 0%..50%:  Clean duck (+ delicate drifting flakes if actively snowing, no pile yet)
 *  - 50%..62.5% (stage1): Soft snowdrifts form around the orange feet + thin frost on head roof
 *  - 62.5%..75% (stage2): Snow bank rises over feet/lower body + thicker snow cap on voxel head
 *  - 75%..87.5% (stage3): High snow mound climbs up torso/neck, eye peeking out + puffy head snowdrift
 *  - 87.5%..100% (stage4): Cozy domed snowdrift blankets the icon with ice-blue shading & glints
 */
function drawSnowCoveredVoxelIcon(
  ctx: CanvasRenderingContext2D,
  size: number,
  percent: number,
  isSnowing: boolean
) {
  ctx.clearRect(0, 0, size, size);

  // Draw the full 100% hero pop-out icon unclipped so it fills the entire Windows 11 taskbar slot!
  if (baseImage && baseImageReady) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(baseImage, 0, 0, size, size);
  }

  // Mask snow overlays strictly to the painted icon silhouette (both circle & popping duck head/feet)
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';

  const raw = clamp01(percent / 100);
  const stage1 = clamp01((raw - 0.5) / 0.125);
  const stage2 = clamp01((raw - 0.625) / 0.125);
  const stage3 = clamp01((raw - 0.75) / 0.125);
  const stage4 = clamp01((raw - 0.875) / 0.125);

  // Subtle falling snow dots during the 4-part prelude (0..50%) and active snow
  if (isSnowing || raw > 0.08) {
    const flakeAlpha = isSnowing ? 0.85 : clamp01(raw * 1.4) * 0.68;
    const flakes = [
      [0.18, 0.22, 1.4],
      [0.82, 0.26, 1.3],
      [0.21, 0.48, 1.15],
      [0.81, 0.52, 1.45],
      [0.52, 0.12, 1.2],
      [0.16, 0.68, 1.2],
    ];
    ctx.save();
    for (const [fx, fy, fr] of flakes) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flakeAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fx * size, fy * size, (fr * size) / 64, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (raw <= 0.5) {
    ctx.restore();
    return;
  }

  // 1. Snow cap resting on top of the flat voxel head (grows smoothly from stage1 -> stage4)
  const capStrength = clamp01(stage1 * 0.35 + stage2 * 0.35 + stage3 * 0.3);
  if (capStrength > 0.02) {
    ctx.save();
    const capGrad = ctx.createLinearGradient(size * 0.28, size * 0.1, size * 0.72, size * 0.28);
    capGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    capGrad.addColorStop(0.65, 'rgba(224, 242, 254, 0.96)');
    capGrad.addColorStop(1, 'rgba(186, 230, 253, 0.92)');
    ctx.fillStyle = capGrad;

    const capThick = size * (0.04 + capStrength * 0.075);
    ctx.beginPath();
    ctx.moveTo(size * 0.26, size * 0.22);
    ctx.quadraticCurveTo(size * 0.49, size * (0.12 - capStrength * 0.04), size * 0.72, size * 0.18);
    ctx.quadraticCurveTo(size * 0.75, size * 0.22 + capThick * 0.45, size * 0.66, size * 0.23 + capThick * 0.65);
    ctx.quadraticCurveTo(size * 0.49, size * 0.21 + capThick * 0.82, size * 0.28, size * 0.26 + capThick * 0.35);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = Math.max(1, size * 0.018);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Progressive bottom-up snowdrift rising over feet -> torso -> neck -> full dome
  const driftHeightFrac =
    0.18 * stage1 +
    0.20 * stage2 +
    0.24 * stage3 +
    0.34 * stage4;
  const topY = size * (0.98 - driftHeightFrac);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-size * 0.04, size * 1.04);
  ctx.lineTo(-size * 0.04, topY + size * 0.08);
  ctx.bezierCurveTo(
    size * 0.18,
    topY - size * (0.04 + stage3 * 0.06),
    size * 0.36,
    topY + size * 0.04,
    size * 0.52,
    topY - size * (0.02 + stage4 * 0.09)
  );
  ctx.bezierCurveTo(
    size * 0.70,
    topY - size * (0.06 + stage2 * 0.05),
    size * 0.88,
    topY + size * 0.03,
    size * 1.04,
    topY + size * 0.07
  );
  ctx.lineTo(size * 1.04, size * 1.04);
  ctx.closePath();

  const snowGrad = ctx.createLinearGradient(0, topY - size * 0.05, 0, size);
  snowGrad.addColorStop(0, '#ffffff');
  snowGrad.addColorStop(0.45, '#f0f9ff');
  snowGrad.addColorStop(0.82, '#dbeafe');
  snowGrad.addColorStop(1, '#bae6fd');
  ctx.fillStyle = snowGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = Math.max(1.2, size * 0.025);
  ctx.stroke();

  if (stage2 > 0.05) {
    const frontY = size * (1.0 - (0.12 * stage2 + 0.18 * stage3 + 0.24 * stage4));
    ctx.beginPath();
    ctx.moveTo(-size * 0.04, size * 1.04);
    ctx.lineTo(-size * 0.04, frontY + size * 0.06);
    ctx.quadraticCurveTo(size * 0.28, frontY - size * 0.07, size * 0.56, frontY + size * 0.03);
    ctx.quadraticCurveTo(size * 0.82, frontY + size * 0.08, size * 1.04, frontY + size * 0.02);
    ctx.lineTo(size * 1.04, size * 1.04);
    ctx.closePath();

    const fgGrad = ctx.createLinearGradient(0, frontY - size * 0.04, 0, size);
    fgGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    fgGrad.addColorStop(0.7, 'rgba(224, 242, 254, 0.94)');
    fgGrad.addColorStop(1, 'rgba(186, 230, 253, 0.95)');
    ctx.fillStyle = fgGrad;
    ctx.fill();
  }

  if (stage4 > 0.1) {
    ctx.globalAlpha = clamp01(stage4);
    ctx.fillStyle = '#ffffff';
    const glints = [
      [0.34, topY + size * 0.14, 2.2],
      [0.64, topY + size * 0.20, 1.9],
      [0.50, topY + size * 0.08, 2.4],
    ];
    for (const [gx, gy, gr] of glints) {
      const r = (gr * size) / 64;
      ctx.beginPath();
      ctx.moveTo(gx * size, gy - r * 1.7);
      ctx.lineTo(gx * size + r * 0.55, gy - r * 0.55);
      ctx.lineTo(gx * size + r * 1.7, gy);
      ctx.lineTo(gx * size + r * 0.55, gy + r * 0.55);
      ctx.lineTo(gx * size, gy + r * 1.7);
      ctx.lineTo(gx * size - r * 0.55, gy + r * 0.55);
      ctx.lineTo(gx * size - r * 1.7, gy);
      ctx.lineTo(gx * size - r * 0.55, gy - r * 0.55);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.restore();
}

function renderAllSnowIconTargets(forceTray = false) {
  if (!baseImageReady) return;
  const ctx = ensureOffscreen();
  if (!ctx || !offscreenCanvas) return;

  // Quantize to 1% visual resolution to prevent redundant redraws
  const qPct = Math.round(clamp01(currentSnowPct / 100) * 100);
  const sig = `${qPct}|${currentIsSnowing ? 1 : 0}`;
  if (!forceTray && sig === lastRenderedSig) return;
  lastRenderedSig = sig;

  drawSnowCoveredVoxelIcon(ctx, ICON_SIZE, qPct, currentIsSnowing);

  // 1. Copy to the collapsed floating companion dock button canvas
  const dockCanvas = document.getElementById('dock-voxel-duck-canvas') as HTMLCanvasElement | null;
  if (dockCanvas) {
    const dCtx = dockCanvas.getContext('2d');
    if (dCtx) {
      dCtx.clearRect(0, 0, dockCanvas.width, dockCanvas.height);
      dCtx.drawImage(offscreenCanvas, 0, 0, dockCanvas.width, dockCanvas.height);
    }
  }

  // 2. Update HTML favicon
  const favLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (favLink) {
    try {
      favLink.href = offscreenCanvas.toDataURL('image/png');
    } catch {
      // ignore
    }
  }

  // 3. Push live RGBA icon to Tauri System Tray + Windows Taskbar icon (throttled cleanly)
  const trayStep = Math.round(qPct / 2) * 2; // 2% steps -> max 50 updates across 2 hours
  const traySig = `${trayStep}|${currentIsSnowing ? 1 : 0}`;
  const now = performance.now();
  if (forceTray || (traySig !== lastTraySyncSig && now - lastTraySyncMs >= 420)) {
    lastTraySyncSig = traySig;
    lastTraySyncMs = now;
    try {
      const imgData = ctx.getImageData(0, 0, ICON_SIZE, ICON_SIZE);
      void invoke('update_app_snow_icon', {
        rgba: Array.from(imgData.data),
        width: ICON_SIZE,
        height: ICON_SIZE,
      }).catch(() => {});
    } catch {
      // ignore outside Tauri runtime
    }
  }
}

export function initSnowIconRenderer() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    baseImage = img;
    baseImageReady = true;
    renderAllSnowIconTargets(true);
  };
  img.src = VOXEL_ICON_URL;

  window.addEventListener('weather-snow-pileup-progress', (ev: Event) => {
    const detail = (
      ev as CustomEvent<{
        percent?: number;
        isSnowing?: boolean;
      }>
    ).detail;
    if (!detail) return;
    currentSnowPct = typeof detail.percent === 'number' ? detail.percent : 0;
    currentIsSnowing = Boolean(detail.isSnowing);
    renderAllSnowIconTargets(false);
  });
}
