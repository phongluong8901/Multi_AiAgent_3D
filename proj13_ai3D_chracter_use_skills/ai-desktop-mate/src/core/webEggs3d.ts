import * as THREE from 'three';
import { scene } from './scene';
import { appState } from './state';
import { getAccessoryCatalogItem } from '../characters/accessories3d';

interface WebEgg3DHandle {
  id: string;
  appAccent: string;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  hoverRing: THREE.Mesh;
  shellMat: THREE.MeshPhongMaterial;
  innerCollarMat: THREE.MeshPhongMaterial;
  accentMat: THREE.MeshPhongMaterial;
  ledMat: THREE.MeshBasicMaterial;
  antennaBeadMat: THREE.MeshBasicMaterial;
  glowMat: THREE.MeshBasicMaterial;
  ironRingMat: THREE.MeshBasicMaterial | null;
  paletteSig: string;
  popTimer: number;
  hoverScale: number;
}

interface SharedEggGeos {
  shellGeo: THREE.LatheGeometry;
  waistCollarGeo: THREE.TorusGeometry;
  seamRingGeo: THREE.TorusGeometry;
  visorBezelGeo: THREE.TorusGeometry;
  lensGeo: THREE.SphereGeometry;
  eyeDotGeo: THREE.SphereGeometry;
  ledGeo: THREE.BoxGeometry;
  earNubGeo: THREE.CapsuleGeometry;
  antennaStemGeo: THREE.CylinderGeometry;
  antennaBeadGeo: THREE.SphereGeometry;
  hoverRingGeo: THREE.TorusGeometry;
  ironArcGeo: THREE.TorusGeometry;
}

let sharedGeos: SharedEggGeos | null = null;
const eggHandles = new Map<string, WebEgg3DHandle>();
let eggsHiddenFlag = localStorage.getItem('mate_web_eggs_hidden') === '1';
const hiddenEggIds = new Set<string>();

export function setWebEgg3DHidden(id: string, hidden: boolean): void {
  if (hidden) hiddenEggIds.add(id);
  else hiddenEggIds.delete(id);
  const h = eggHandles.get(id);
  if (h) {
    h.root.visible =
      !eggsHiddenFlag && !hiddenEggIds.has(id) && !appState.isMigratedOut && appState.avatarGroup.visible;
  }
}

export function setHiddenWebEggIds3D(ids: Iterable<string>): void {
  hiddenEggIds.clear();
  for (const id of ids) hiddenEggIds.add(id);
  eggHandles.forEach((h, id) => {
    h.root.visible =
      !eggsHiddenFlag && !hiddenEggIds.has(id) && !appState.isMigratedOut && appState.avatarGroup.visible;
  });
}

function getSharedEggGeos(): SharedEggGeos {
  if (sharedGeos) return sharedGeos;

  // Sculpted 3D MicroDuck Egg ovoid silhouette (~37px tall at scale 1.0)
  const profile: THREE.Vector2[] = [];
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI;
    const y = -Math.cos(t) * 18.5;
    const r = Math.max(0.001, Math.sin(t) * (13.2 - 3.4 * Math.cos(t)));
    profile.push(new THREE.Vector2(r, y));
  }

  const shellGeo = new THREE.LatheGeometry(profile, 24);
  shellGeo.computeVertexNormals();

  sharedGeos = {
    shellGeo,
    waistCollarGeo: new THREE.TorusGeometry(13.1, 1.35, 10, 28),
    seamRingGeo: new THREE.TorusGeometry(12.6, 0.72, 8, 24),
    visorBezelGeo: new THREE.TorusGeometry(4.4, 1.15, 10, 24),
    lensGeo: new THREE.SphereGeometry(3.6, 16, 12),
    eyeDotGeo: new THREE.SphereGeometry(0.95, 8, 8),
    ledGeo: new THREE.BoxGeometry(3.2, 1.15, 0.8),
    earNubGeo: new THREE.CapsuleGeometry(1.75, 2.8, 6, 12),
    antennaStemGeo: new THREE.CylinderGeometry(0.65, 0.85, 4.2, 8),
    antennaBeadGeo: new THREE.SphereGeometry(1.6, 12, 10),
    hoverRingGeo: new THREE.TorusGeometry(9.2, 1.0, 8, 28),
    ironArcGeo: new THREE.TorusGeometry(3.15, 0.48, 8, 20),
  };
  return sharedGeos;
}

function resolveCostumeEggPalette(appAccentHex: string): {
  body: string;
  accent: string;
  glow: string;
  antenna: string;
  isIronMan: boolean;
  sig: string;
} {
  const acc = appState.activeAccessory || 'none';
  const meta = getAccessoryCatalogItem(acc);
  const body = appState.duckBodyColor || meta.duckBodyColor || '#f4f4f6';
  const accent = appState.duckAccentColor || meta.duckAccentColor || '#f97316';
  const particleHex = `#${(meta.particleColor & 0xffffff).toString(16).padStart(6, '0')}`;
  const isDefault = acc === 'none';
  const glow = isDefault ? appAccentHex || accent : particleHex;
  const antenna =
    acc === 'santa_claus'
      ? '#facc15'
      : acc === 'ironman'
        ? '#38bdf8'
        : isDefault
          ? appAccentHex || accent
          : particleHex;
  return {
    body,
    accent,
    glow,
    antenna,
    isIronMan: acc === 'ironman',
    sig: `${body}|${accent}|${acc}|${appAccentHex}`,
  };
}

export function ensureWebEgg3D(id: string, appAccent = '#38bdf8'): void {
  const safeAppAccent = /^#[0-9a-f]{3,8}$/i.test(appAccent) ? appAccent : '#38bdf8';
  const existing = eggHandles.get(id);
  if (existing) {
    existing.appAccent = safeAppAccent;
    existing.ledMat.color.set(safeAppAccent);
    return;
  }

  const geos = getSharedEggGeos();
  const pal = resolveCostumeEggPalette(safeAppAccent);

  const root = new THREE.Group();
  root.name = `web_egg_${id}`;
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const shellMat = new THREE.MeshPhongMaterial({
    color: new THREE.Color(pal.body),
    shininess: 52,
    specular: 0x3b4454,
  });
  const innerCollarMat = new THREE.MeshPhongMaterial({
    color: 0x1e293b,
    shininess: 48,
    specular: 0x475569,
  });
  const accentMat = new THREE.MeshPhongMaterial({
    color: new THREE.Color(pal.accent),
    shininess: 56,
    specular: 0x4b5563,
  });
  const lensMat = new THREE.MeshPhongMaterial({
    color: 0x050811,
    shininess: 115,
    specular: 0x99bbcc,
  });
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const ledMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(safeAppAccent) });
  const antennaBeadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.antenna) });
  const glowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(pal.glow),
    transparent: true,
    opacity: 0.78,
  });
  const ironRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: pal.isIronMan ? 0.92 : 0.0,
  });

  // Main ovoid shell
  const shellMesh = new THREE.Mesh(geos.shellGeo, shellMat);
  bodyPivot.add(shellMesh);

  // Mechanical waist collar & seam ring
  const waist = new THREE.Mesh(geos.waistCollarGeo, accentMat);
  waist.rotation.x = Math.PI / 2;
  waist.position.y = -2.5;
  bodyPivot.add(waist);

  const seam = new THREE.Mesh(geos.seamRingGeo, innerCollarMat);
  seam.rotation.x = Math.PI / 2;
  seam.position.y = -5.2;
  bodyPivot.add(seam);

  // Front MicroDuck Camera Visor (+Z)
  const bezel = new THREE.Mesh(geos.visorBezelGeo, accentMat);
  bezel.position.set(0, 2.5, 11.4);
  bodyPivot.add(bezel);

  const ironArc = new THREE.Mesh(geos.ironArcGeo, ironRingMat);
  ironArc.position.set(0, 2.5, 12.1);
  ironArc.visible = pal.isIronMan;
  bodyPivot.add(ironArc);

  const lens = new THREE.Mesh(geos.lensGeo, lensMat);
  lens.scale.set(1, 1, 0.55);
  lens.position.set(0, 2.5, 11.35);
  bodyPivot.add(lens);

  const glint = new THREE.Mesh(geos.eyeDotGeo, dotMat);
  glint.position.set(1.3, 3.7, 13.35);
  bodyPivot.add(glint);

  // App-specific status LED beside eye
  const led = new THREE.Mesh(geos.ledGeo, ledMat);
  led.position.set(6.4, 2.0, 10.6);
  led.rotation.y = 0.42;
  bodyPivot.add(led);

  // Side cyber ear / wing nubs
  const earL = new THREE.Mesh(geos.earNubGeo, accentMat);
  earL.position.set(-13.0, -2.5, 0);
  bodyPivot.add(earL);

  const earR = new THREE.Mesh(geos.earNubGeo, accentMat);
  earR.position.set(13.0, -2.5, 0);
  bodyPivot.add(earR);

  // Top mini antenna stem & glowing bead
  const stem = new THREE.Mesh(geos.antennaStemGeo, innerCollarMat);
  stem.position.set(0, 19.6, 0);
  bodyPivot.add(stem);

  const bead = new THREE.Mesh(geos.antennaBeadGeo, antennaBeadMat);
  bead.position.set(0, 22.1, 0);
  bodyPivot.add(bead);

  // Hover-thruster halo underneath
  const hoverRing = new THREE.Mesh(geos.hoverRingGeo, glowMat);
  hoverRing.rotation.x = Math.PI / 2;
  hoverRing.position.set(0, -20.5, 0);
  root.add(hoverRing);

  root.visible = !eggsHiddenFlag && !appState.isMigratedOut && appState.avatarGroup.visible;
  root.visible =
    !eggsHiddenFlag && !hiddenEggIds.has(id) && !appState.isMigratedOut && appState.avatarGroup.visible;
  scene.add(root);

  eggHandles.set(id, {
    id,
    appAccent: safeAppAccent,
    root,
    bodyPivot,
    hoverRing,
    shellMat,
    innerCollarMat,
    accentMat,
    ledMat,
    antennaBeadMat,
    glowMat,
    ironRingMat,
    paletteSig: pal.sig,
    popTimer: 0,
    hoverScale: 1.0,
  });
}

export function removeWebEgg3D(id: string): void {
  const handle = eggHandles.get(id);
  if (!handle) return;
  eggHandles.delete(id);
  scene.remove(handle.root);

  const mats = new Set<THREE.Material>();
  handle.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => mats.add(m));
      } else if (obj.material) {
        mats.add(obj.material);
      }
    }
  });
  mats.forEach((m) => m.dispose());
}

export function triggerWebEgg3DPop(id: string): void {
  const handle = eggHandles.get(id);
  if (handle) {
    handle.popTimer = 0.42;
  }
}

export function hideAllWebEggs3D(hidden: boolean): void {
  eggsHiddenFlag = hidden;
  eggHandles.forEach((h, id) => {
    h.root.visible =
      !hidden && !hiddenEggIds.has(id) && !appState.isMigratedOut && appState.avatarGroup.visible;
  });
}

export function syncWebEgg3DTransform(
  id: string,
  opts: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    index: number;
    trailDir: number;
    modelScale: number;
    hovered: boolean;
    simTime: number;
    delta: number;
  }
): void {
  const handle = eggHandles.get(id);
  if (!handle) return;

  handle.root.visible =
    !eggsHiddenFlag && !hiddenEggIds.has(id) && !appState.isMigratedOut && appState.avatarGroup.visible;

  // Dynamic costume palette sync without material reallocation
  const pal = resolveCostumeEggPalette(handle.appAccent);
  if (pal.sig !== handle.paletteSig) {
    handle.paletteSig = pal.sig;
    handle.shellMat.color.set(pal.body);
    handle.accentMat.color.set(pal.accent);
    handle.glowMat.color.set(pal.glow);
    handle.antennaBeadMat.color.set(pal.antenna);
    handle.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material === handle.ironRingMat && handle.ironRingMat) {
        obj.visible = pal.isIronMan;
        handle.ironRingMat.opacity = pal.isIronMan ? 0.92 : 0.0;
      }
    });
  }

  const dt = Math.min(0.05, Math.max(0.001, opts.delta));

  // Position maps DOM (x, y) to Three.js Orthographic (+X, -Y)
  handle.root.position.set(opts.x, -opts.y, 24 - opts.index * 6);

  // Smooth hover scale
  const targetHoverScale = opts.hovered ? 1.16 : 1.0;
  handle.hoverScale = THREE.MathUtils.lerp(
    handle.hoverScale,
    targetHoverScale,
    Math.min(1, dt * 14)
  );

  // Elastic pop squash/stretch curve
  let squashX = 1.0;
  let squashY = 1.0;
  let popRoll = 0;
  if (handle.popTimer > 0) {
    handle.popTimer = Math.max(0, handle.popTimer - dt);
    const p = 1.0 - handle.popTimer / 0.42;
    const wave = Math.sin(p * Math.PI * 3.0) * (1.0 - p);
    squashX = 1.0 - wave * 0.16;
    squashY = 1.0 + wave * 0.22;
    popRoll = Math.sin(p * Math.PI * 2.0) * 0.18 * (1.0 - p);
  }

  const baseScale = opts.modelScale || 1.0;
  handle.root.scale.set(
    baseScale * handle.hoverScale * squashX,
    baseScale * handle.hoverScale * squashY,
    baseScale * handle.hoverScale * squashX
  );

  // 3D yaw: face slightly along duck motion, turn front-on when hovered
  const targetYaw = opts.hovered
    ? Math.sin(opts.simTime * 2.2 + opts.index) * 0.14
    : (opts.trailDir >= 0 ? 0.28 : -0.28) + Math.sin(opts.simTime * 1.4 + opts.index) * 0.12;
  handle.bodyPivot.rotation.y = THREE.MathUtils.lerp(
    handle.bodyPivot.rotation.y,
    targetYaw,
    Math.min(1, dt * 10)
  );

  const velTiltZ = THREE.MathUtils.clamp(-opts.vx * 0.00055, -0.28, 0.28);
  const velTiltX = THREE.MathUtils.clamp(opts.vy * 0.00035, -0.18, 0.18);
  handle.bodyPivot.rotation.z = THREE.MathUtils.lerp(
    handle.bodyPivot.rotation.z,
    velTiltZ + popRoll,
    Math.min(1, dt * 12)
  );
  handle.bodyPivot.rotation.x = THREE.MathUtils.lerp(
    handle.bodyPivot.rotation.x,
    velTiltX,
    Math.min(1, dt * 12)
  );

  // Hover thruster halo pulse & gentle float
  const pulse = 0.88 + Math.sin(opts.simTime * 4.2 + opts.index * 1.3) * 0.12;
  handle.hoverRing.scale.set(pulse, pulse, 1);
  handle.hoverRing.rotation.z = opts.simTime * 1.5;
  handle.glowMat.opacity = (opts.hovered ? 0.95 : 0.68) + Math.sin(opts.simTime * 4.0) * 0.12;
}
