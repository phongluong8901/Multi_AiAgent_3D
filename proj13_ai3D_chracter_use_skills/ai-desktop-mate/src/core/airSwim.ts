import * as THREE from 'three';
import { appState } from './state';
import { scene } from './scene';
import { spawnParticles, spawnShockwave, showJetpack, showParachute } from './particles';
import { playDuckQuackSound, playWhooshSound } from './soundFx';
import { isWaterPoolActive, triggerStopSwimming } from './waterPool';

type SpeakCallback = (text: string) => void;
let speakCb: SpeakCallback | null = null;

export function registerAirSwimSpeakCallback(cb: SpeakCallback) {
  speakCb = cb;
}

function speak(text: string) {
  speakCb?.(text);
}

interface AirRippleItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  driftX: number;
  driftY: number;
}

const activeRipples: AirRippleItem[] = [];
let sharedRippleGeo: THREE.RingGeometry | null = null;

function spawnAirRippleRing(
  screenX: number,
  screenY: number,
  facingDir: number,
  boosted = false
): void {
  if (!sharedRippleGeo) {
    sharedRippleGeo = new THREE.RingGeometry(10, 13.4, 28);
  }
  const mat = new THREE.MeshBasicMaterial({
    color: boosted ? 0x38bdf8 : 0x7dd3fc,
    transparent: true,
    opacity: boosted ? 0.62 : 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(sharedRippleGeo, mat);
  const s = appState.modelScale || 1.0;
  // Convert desktop screen coords (posX, posY) to Three.js world coords (x, -y)
  mesh.position.set(screenX, -screenY, -8);
  // Angle ring perpendicular to horizontal glide so it looks like a 3D air-wake ring behind the feet
  mesh.rotation.y = facingDir >= 0 ? Math.PI * 0.34 : -Math.PI * 0.34;
  mesh.rotation.x = 0.22;
  const startScale = (boosted ? 0.72 : 0.46) * s;
  mesh.scale.setScalar(startScale);
  scene.add(mesh);

  activeRipples.push({
    mesh,
    mat,
    age: 0,
    maxAge: boosted ? 0.95 : 0.78,
    startScale,
    endScale: (boosted ? 3.2 : 2.15) * s,
    driftX: -facingDir * (boosted ? 42 : 24),
    driftY: (Math.random() - 0.5) * 14,
  });
}

function stepAirRipples(dt: number): void {
  for (let i = activeRipples.length - 1; i >= 0; i--) {
    const r = activeRipples[i];
    r.age += dt;
    if (r.age >= r.maxAge) {
      scene.remove(r.mesh);
      r.mat.dispose();
      activeRipples.splice(i, 1);
      continue;
    }
    const u = r.age / r.maxAge;
    const ease = 1 - Math.pow(1 - u, 2);
    r.mesh.scale.setScalar(THREE.MathUtils.lerp(r.startScale, r.endScale, ease));
    r.mesh.position.x += r.driftX * dt;
    r.mesh.position.y -= r.driftY * dt;
    r.mat.opacity = (1 - u) * (1 - u) * 0.52;
  }
}

function clearAirRipples(): void {
  for (let i = activeRipples.length - 1; i >= 0; i--) {
    scene.remove(activeRipples[i].mesh);
    activeRipples[i].mat.dispose();
  }
  activeRipples.length = 0;
}

interface AirSwimSession {
  elapsed: number;
  duration: number;
  phase: 'takeoff' | 'cruise' | 'landing';
  phaseT: number;
  startX: number;
  startY: number;
  cruiseStartY: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  climbPitch: number;
  rollBias: number;
  bubbleAccum: number;
  rippleAccum: number;
  chirpAccum: number;
  waypointTimer: number;
  cursorReactCooldown: number;
  playfulBoostTimer: number;
}

let session: AirSwimSession | null = null;

function getSafeFloorY(): number {
  const taskbarMargin = 54;
  return Math.max(260, (appState.H || window.innerHeight || 1080) - taskbarMargin);
}

function syncAirSwimButtonUi(active: boolean) {
  const btn = document.getElementById('btn-act-air-swim') as HTMLButtonElement | null;
  if (!btn) return;
  const label = active ? 'Dừng Bơi Không Trung' : 'Vịt Bơi Không Trung';
  if (btn.textContent !== label) {
    btn.textContent = label;
  }
  btn.classList.toggle('is-active', active);
}

function pickNextAirSwimWaypoint(prevX: number, prevY: number): { x: number; y: number } {
  const w = appState.W || window.innerWidth || 1920;
  const floorY = getSafeFloorY();
  const minX = 115;
  const maxX = Math.max(minX + 120, w - 115);
  const minY = Math.max(140, Math.round(floorY * 0.24));
  const maxY = Math.max(minY + 90, Math.round(floorY * 0.72));

  const goRight = prevX < w * 0.5;
  const spanX = maxX - minX;
  const x = goRight
    ? minX + spanX * (0.58 + Math.random() * 0.36)
    : minX + spanX * (0.06 + Math.random() * 0.36);

  const midY = (minY + maxY) * 0.5;
  const y =
    prevY > midY
      ? minY + (midY - minY) * (0.15 + Math.random() * 0.7)
      : midY + (maxY - midY) * (0.15 + Math.random() * 0.7);

  return {
    x: THREE.MathUtils.clamp(x, minX, maxX),
    y: THREE.MathUtils.clamp(y, minY, maxY),
  };
}

export function isAirSwimActive(): boolean {
  return session !== null && appState.state === 'AIR_SWIMMING';
}

export function getAirSwimMotionHint(): { climbPitch: number; rollBias: number } {
  if (!session) return { climbPitch: 0, rollBias: 0 };
  return { climbPitch: session.climbPitch, rollBias: session.rollBias };
}

export function triggerAirSwim(announce = true, durationSec = 11.5): boolean {
  if (isWaterPoolActive()) {
    triggerStopSwimming(false);
  }
  showJetpack(false);
  showParachute(false);
  appState.activeWindowTask = null;
  appState.attachedWindowHwnd = null;
  appState.foodTarget = null;
  appState.velX = 0;
  appState.velY = 0;

  const floorY = getSafeFloorY();
  const startX = appState.posX;
  const startY = appState.posY;
  const cruiseStartY = THREE.MathUtils.clamp(
    Math.min(startY - 125, floorY * 0.56),
    155,
    Math.max(170, floorY - 135)
  );
  const firstWp = pickNextAirSwimWaypoint(startX, cruiseStartY);

  session = {
    elapsed: 0,
    duration: Math.max(4.5, durationSec),
    phase: 'takeoff',
    phaseT: 0,
    startX,
    startY,
    cruiseStartY,
    targetX: firstWp.x,
    targetY: firstWp.y,
    vx: firstWp.x >= startX ? 110 : -110,
    vy: -80,
    climbPitch: -0.25,
    rollBias: 0,
    bubbleAccum: 0,
    rippleAccum: 0,
    chirpAccum: 0,
    waypointTimer: 0,
    cursorReactCooldown: 0.8,
    playfulBoostTimer: 0,
  };

  appState.walkDir = firstWp.x >= startX ? 1 : -1;
  appState.setState('AIR_SWIMMING');
  appState.setExpression('happy', Math.max(4.0, durationSec));
  syncAirSwimButtonUi(true);

  spawnShockwave(startX, startY - 24, 0x38bdf8);
  spawnAirRippleRing(startX, startY - 22, appState.walkDir, true);
  spawnParticles(startX, startY - 36, 12, 0x7dd3fc);
  playWhooshSound(startX);
  if (announce) {
    speak('Quạc quạc! Đạp chân bơi lượn giữa không trung nào! Rê chuột chạm vào tớ để tăng tốc lượn vòng nhé!');
  }
  return true;
}

export function stopAirSwim(announce = false, softDrop = true): void {
  const wasActive = session !== null || appState.state === 'AIR_SWIMMING';
  session = null;
  clearAirRipples();
  syncAirSwimButtonUi(false);
  if (!wasActive) return;

  if (appState.state === 'AIR_SWIMMING') {
    const floorY = getSafeFloorY();
    appState.velX = 0;
    appState.velY = softDrop && appState.posY < floorY - 12 ? 1.4 : 0;
    appState.setState(softDrop && appState.posY < floorY - 12 ? 'FALLING' : 'IDLE');
    appState.squashX = 1.0;
    appState.squashY = 1.0;
  }
  if (announce) {
    speak('Hạ cánh xong rồi! Bơi trên không đã thật đấy!');
  }
}

export function stepAirSwim(delta: number): boolean {
  const dt = Math.min(0.05, Math.max(0.001, delta));
  if (activeRipples.length > 0) {
    stepAirRipples(dt);
  }

  if (!session) {
    if (appState.state === 'AIR_SWIMMING') {
      appState.setState('IDLE');
    }
    return false;
  }

  if (appState.state !== 'AIR_SWIMMING') {
    session = null;
    clearAirRipples();
    syncAirSwimButtonUi(false);
    return false;
  }

  const s = session;
  s.elapsed += dt;
  s.phaseT += dt;
  if (s.cursorReactCooldown > 0) s.cursorReactCooldown = Math.max(0, s.cursorReactCooldown - dt);
  if (s.playfulBoostTimer > 0) s.playfulBoostTimer = Math.max(0, s.playfulBoostTimer - dt);

  const w = appState.W || window.innerWidth || 1920;
  const floorY = getSafeFloorY();
  const wallLeft = 68;
  const wallRight = Math.max(wallLeft + 100, w - 68);
  const ceilingY = 115;

  const takeoffDur = 0.65;
  const landingDur = 0.85;
  const cruiseEnd = Math.max(takeoffDur + 1.5, s.duration - landingDur);

  if (s.phase === 'takeoff') {
    const u = Math.min(1, s.phaseT / takeoffDur);
    const ease = 1 - Math.pow(1 - u, 3);
    const prevX = appState.posX;
    const prevY = appState.posY;
    const driftX = (s.targetX >= s.startX ? 1 : -1) * 42 * ease;
    appState.posX = THREE.MathUtils.clamp(s.startX + driftX, wallLeft, wallRight);
    appState.posY = THREE.MathUtils.lerp(s.startY, s.cruiseStartY, ease);
    s.vx = (appState.posX - prevX) / dt;
    s.vy = (appState.posY - prevY) / dt;
    s.climbPitch = THREE.MathUtils.lerp(s.climbPitch, -0.34, Math.min(1, dt * 8));
    s.rollBias = Math.sin(s.elapsed * 8) * 0.08;
    appState.walkDir = s.targetX >= s.startX ? 1 : -1;

    if (u >= 1) {
      s.phase = 'cruise';
      s.phaseT = 0;
    }
  } else if (s.phase === 'cruise') {
    s.waypointTimer += dt;

    // Playful cursor hover reaction: if user brushes mouse near swimming duck, duck playfully swoops & speeds up!
    const scale = appState.modelScale || 1.0;
    const distCursor = Math.hypot(
      appState.globalCursorX - appState.posX,
      appState.globalCursorY - (appState.posY - 38 * scale)
    );
    if (distCursor < 96 * scale && s.cursorReactCooldown <= 0) {
      s.cursorReactCooldown = 1.5;
      s.playfulBoostTimer = 0.95;
      // Pick a playful swoop target away from cursor with vertical arc
      const awayX = appState.posX >= appState.globalCursorX ? 1 : -1;
      s.targetX = THREE.MathUtils.clamp(appState.posX + awayX * (220 + Math.random() * 140), wallLeft + 30, wallRight - 30);
      const liftDir = appState.posY > floorY * 0.45 ? -1 : 1;
      s.targetY = THREE.MathUtils.clamp(appState.posY + liftDir * (95 + Math.random() * 65), ceilingY + 20, floorY - 120);
      s.waypointTimer = 0;
      appState.setExpression('happy', 2.8);
      playDuckQuackSound(appState.posX);
      spawnAirRippleRing(appState.posX, appState.posY - 22 * scale, appState.walkDir, true);
      spawnParticles(appState.posX, appState.posY - 30 * scale, 10, 0x38bdf8);
    }

    const dx = s.targetX - appState.posX;
    const dy = s.targetY - appState.posY;
    const dist = Math.hypot(dx, dy);

    if (dist < 64 || s.waypointTimer > 3.8) {
      const nextWp = pickNextAirSwimWaypoint(appState.posX, appState.posY);
      s.targetX = nextWp.x;
      s.targetY = nextWp.y;
      s.waypointTimer = 0;
    }

    const isBoosted = s.playfulBoostTimer > 0;
    const desiredSpeed = isBoosted ? 275 : 165;
    const invD = dist > 1 ? 1 / dist : 0;
    const waveVy = Math.cos(s.elapsed * (isBoosted ? 5.2 : 3.1)) * (isBoosted ? 76 : 52);
    const desiredVx = dx * invD * desiredSpeed;
    const desiredVy = dy * invD * (desiredSpeed * 0.72) + waveVy;

    const steerRate = Math.min(1, dt * (isBoosted ? 6.2 : 3.6));
    s.vx = THREE.MathUtils.lerp(s.vx, desiredVx, steerRate);
    s.vy = THREE.MathUtils.lerp(s.vy, desiredVy, steerRate);

    appState.posX = THREE.MathUtils.clamp(appState.posX + s.vx * dt, wallLeft, wallRight);
    appState.posY = THREE.MathUtils.clamp(appState.posY + s.vy * dt, ceilingY, floorY - 82);

    if (Math.abs(s.vx) > 14) {
      appState.walkDir = s.vx >= 0 ? 1 : -1;
    }

    const targetClimb = THREE.MathUtils.clamp((s.vy / 220) * 0.42, -0.36, 0.36);
    s.climbPitch = THREE.MathUtils.lerp(s.climbPitch, targetClimb, Math.min(1, dt * 6));
    const playfulSwirl = isBoosted ? Math.sin(s.elapsed * 14) * 0.34 : 0;
    s.rollBias = THREE.MathUtils.lerp(
      s.rollBias,
      THREE.MathUtils.clamp((s.vx / 200) * 0.14 + playfulSwirl, -0.45, 0.45),
      Math.min(1, dt * 6)
    );

    if (s.elapsed >= cruiseEnd) {
      s.phase = 'landing';
      s.phaseT = 0;
      s.startX = appState.posX;
      s.startY = appState.posY;
    }
  } else {
    const u = Math.min(1, s.phaseT / landingDur);
    const ease = u * u * (3 - 2 * u);
    const landX = THREE.MathUtils.clamp(s.startX + appState.walkDir * 36 * ease, wallLeft, wallRight);
    appState.posX = landX;
    appState.posY = THREE.MathUtils.lerp(s.startY, floorY, ease);
    s.climbPitch = THREE.MathUtils.lerp(s.climbPitch, 0.12 * (1 - u), Math.min(1, dt * 7));
    s.rollBias = THREE.MathUtils.lerp(s.rollBias, 0, Math.min(1, dt * 7));

    if (u >= 1) {
      appState.posY = floorY;
      appState.velX = 0;
      appState.velY = 0;
      appState.squashX = 1.14;
      appState.squashY = 0.88;
      spawnParticles(appState.posX, floorY - 12, 8, 0x7dd3fc);
      stopAirSwim(false, false);
      return true;
    }
  }

  // Emit 3D expanding air-ripple wake rings synced to foot-kick cadence
  const isBoosted = s.playfulBoostTimer > 0;
  s.rippleAccum += dt;
  const rippleCadence = isBoosted ? 0.16 : 0.28;
  if (s.rippleAccum >= rippleCadence) {
    s.rippleAccum = 0;
    const scale = appState.modelScale || 1.0;
    const behindX = appState.posX - appState.walkDir * (38 * scale);
    const feetY = appState.posY - 22 * scale;
    spawnAirRippleRing(behindX, feetY, appState.walkDir, isBoosted);
  }

  // Emit air-water bubble trail behind kicking feet
  s.bubbleAccum += dt;
  if (s.bubbleAccum >= (isBoosted ? 0.065 : 0.11)) {
    s.bubbleAccum = 0;
    const scale = appState.modelScale || 1.0;
    const behindX = appState.posX - appState.walkDir * (34 * scale) + (Math.random() - 0.5) * 14;
    const feetY = appState.posY - 18 * scale + (Math.random() - 0.5) * 12;
    const color = Math.random() < 0.55 ? 0x38bdf8 : Math.random() < 0.7 ? 0x7dd3fc : 0xe0f2fe;
    spawnParticles(behindX, feetY, isBoosted ? 2 : 1, color);
  }

  s.chirpAccum += dt;
  if (s.chirpAccum >= 4.2 && s.phase === 'cruise') {
    s.chirpAccum = 0;
    playDuckQuackSound(appState.posX);
  }

  return true;
}
