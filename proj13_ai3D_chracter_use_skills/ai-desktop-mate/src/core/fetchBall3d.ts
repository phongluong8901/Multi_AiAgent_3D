/**
 * fetchBall3d.ts — Interactive 3D Physics Ball Drop & Duck Fetch Effect.
 *
 * Flow:
 * 1. DROPPING_BOUNCING: Spawns a 3D sporty ball at a random spot above & around the duck.
 *    Real gravity, elastic floor/wall bounces with squash-stretch, rolling friction & spin.
 * 2. RUNNING_TO_BALL: Duck turns toward the ball and sprints over while the ball settles.
 * 3. BITE_PICKUP: Duck opens beak, dips slightly, grabs the ball into its beak.
 * 4. RETURNING_HOME: Duck trots happily back to its original spot carrying the ball in its beak.
 * 5. VANISH_CELEBRATE: Duck drops/celebrates and the ball smoothly scales out & disappears with sparkles.
 * Strictly zero emojis.
 */

import * as THREE from 'three';
import { scene } from './scene';
import { appState, getDesktopFloorY } from './state';
import { spawnParticles, spawnShockwave } from './particles';
import {
  playDuckQuackSound,
  playJumpSound,
  playSuccessChimeSound,
  playWhooshSound,
} from './soundFx';
import {
  getRealMicroDuckMouthTipWorldPos,
  isRealMicroDuckMounted,
  setRealMicroDuckJawOverride,
} from '../characters/microduck/microduckRealModel';
import { isDesktopIconTaskActive } from '../physics/desktopIconInteract';
import { isWaterPoolActive, triggerStopSwimming } from './waterPool';
import { isP2pSessionActive } from './p2pArenaBridge';
import { stopAllClips } from './animationBinder';
import { cancelWindowSwing, isWindowSwingActive } from '../physics/windowSwing';
import {
  getRlArena3dMode,
  isRlArena3dActive,
  startRlArena3d,
  stopRlArena3d,
} from './rlArenaBridge';
import { isMicroDuckRlReady } from '../physics/microduckRlEngine';

type FetchBallPhase =
  | 'DROPPING_BOUNCING'
  | 'RUNNING_TO_BALL'
  | 'BITE_PICKUP'
  | 'RETURNING_HOME'
  | 'VANISH_CELEBRATE';

interface FetchBallSession {
  phase: FetchBallPhase;
  phaseTimer: number;
  homeX: number;
  floorY: number;
  ballX: number;
  ballY: number;
  ballVx: number;
  ballVy: number;
  ballRadius: number;
  bounceCount: number;
  squashAmt: number;
  pickupStartX: number;
  pickupStartY: number;
  biteQuacked: boolean;
  accentHex: number;
  ballGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
}

const tmpMouthWorld = new THREE.Vector3();
let fetchSession: FetchBallSession | null = null;
let speakCb: ((msg: string) => void) | null = null;

const BALL_PALETTES: Array<{ base: number; stripe: number; accent: number }> = [
  { base: 0xd9f99d, stripe: 0xffffff, accent: 0x84cc16 }, // Tennis volt green
  { base: 0xf8fafc, stripe: 0xf97316, accent: 0xf97316 }, // Classic orange-white ball
  { base: 0x38bdf8, stripe: 0xfef08a, accent: 0x38bdf8 }, // Sky-gold beach ball
];

export function registerFetchBallSpeakCallback(cb: (msg: string) => void) {
  speakCb = cb;
}

function speak(msg: string) {
  if (speakCb) speakCb(msg);
}

export function isFetchBallActive(): boolean {
  return fetchSession !== null || (isRlArena3dActive() && getRlArena3dMode() === 'ball_fetch');
}

export function hasFetchBallVisuals(): boolean {
  return fetchSession !== null;
}

function disposeObject3D(obj: THREE.Object3D | null) {
  if (!obj) return;
  scene.remove(obj);
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

export function cancelFetchBall3D() {
  if (isRlArena3dActive() && getRlArena3dMode() === 'ball_fetch') {
    stopRlArena3d(false);
  }
  if (!fetchSession) return;
  disposeObject3D(fetchSession.ballGroup);
  disposeObject3D(fetchSession.shadowMesh);
  fetchSession = null;
  setRealMicroDuckJawOverride(null);
}

function buildFetchBallMesh(radius: number, baseHex: number, stripeHex: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fetch_ball_3d';

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 24, 18),
    new THREE.MeshStandardMaterial({
      color: baseHex,
      roughness: 0.34,
      metalness: 0.08,
    })
  );
  group.add(sphere);

  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeHex,
    roughness: 0.38,
    metalness: 0.06,
  });
  const band1 = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.96, radius * 0.13, 8, 24), stripeMat);
  const band2 = band1.clone();
  band2.rotation.y = Math.PI / 2;
  group.add(band1, band2);

  // Small center dots so spin rotation is super crisp and readable while rolling
  const dotMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.4,
    metalness: 0.1,
  });
  for (const dir of [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
  ]) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.18, 10, 8), dotMat);
    dot.position.set(dir[0] * radius * 0.9, dir[1] * radius * 0.9, dir[2] * radius * 0.9);
    group.add(dot);
  }

  return group;
}

function getBeakScreenPos(s: number): { x: number; y: number } {
  if (isRealMicroDuckMounted() && getRealMicroDuckMouthTipWorldPos(tmpMouthWorld)) {
    // Convert Three.js world (x, y_up) -> screen (x, y_down)
    return {
      x: tmpMouthWorld.x + appState.walkDir * 6 * s,
      y: -tmpMouthWorld.y + 4 * s,
    };
  }
  return {
    x: appState.posX + appState.walkDir * 32 * s,
    y: appState.posY - 96 * s,
  };
}

export function triggerFetchBallDrop(manual = true): boolean {
  if (
    appState.state === 'DRAGGING' ||
    isDesktopIconTaskActive() ||
    isP2pSessionActive() ||
    appState.isEdgePeekMode ||
    appState.isMigratedOut
  ) {
    return false;
  }

  if (manual) {
    stopAllClips();
    if (isWindowSwingActive()) cancelWindowSwing();
    if (isWaterPoolActive()) triggerStopSwimming(false);
    appState.activeWindowTask = null;
    appState.attachedWindowHwnd = null;
    appState.foodTarget = null;
  }

  // Real 3D MuJoCo + ONNX RL Ball Drop & Fetch for MicroDuck (full 3D bouncing, rolling, velstand walk, ground_pick bite!)
  if (
    appState.builtinModelType === 'microduck' &&
    appState.microduckRlMode &&
    isMicroDuckRlReady()
  ) {
    if (fetchSession) {
      disposeObject3D(fetchSession.ballGroup);
      disposeObject3D(fetchSession.shadowMesh);
      fetchSession = null;
    }
    return startRlArena3d('ball_fetch');
  }

  if (manual && isRlArena3dActive()) {
    stopRlArena3d(false);
  }

  cancelFetchBall3D();

  const s = appState.modelScale || 1.0;
  const w = appState.W || window.innerWidth || 1920;
  const floorY = getDesktopFloorY(appState.H || window.innerHeight || 1080);
  const ballRadius = Math.max(12, Math.round(15.5 * s));

  const homeX = THREE.MathUtils.clamp(appState.posX, 90, w - 90);
  const spaceLeft = homeX - 110;
  const spaceRight = w - 110 - homeX;

  let dir: 1 | -1;
  if (spaceLeft < 180 && spaceRight >= 180) {
    dir = 1;
  } else if (spaceRight < 180 && spaceLeft >= 180) {
    dir = -1;
  } else {
    dir = Math.random() < 0.5 ? 1 : -1;
  }

  const maxDist = Math.min(330, Math.max(150, dir > 0 ? spaceRight * 0.72 : spaceLeft * 0.72));
  const dropOffset = 110 + Math.random() * Math.max(40, maxDist - 110);
  const spawnX = THREE.MathUtils.clamp(homeX + dir * dropOffset, 85, w - 85);
  const spawnY = Math.max(70, floorY - (250 + Math.random() * 110) * s);

  // Give initial horizontal velocity outward (or slightly angled) so it bounces & rolls naturally!
  const rollDir =
    (dir > 0 && spawnX < w - 210) || (dir < 0 && spawnX > 210)
      ? dir
      : -dir;
  const initVx = rollDir * (135 + Math.random() * 115) * s;
  const initVy = -(45 + Math.random() * 55) * s;

  const palette = BALL_PALETTES[Math.floor(Math.random() * BALL_PALETTES.length)];
  const ballGroup = buildFetchBallMesh(ballRadius, palette.base, palette.stripe);
  ballGroup.position.set(spawnX, -spawnY, 18);
  scene.add(ballGroup);

  const shadowMesh = new THREE.Mesh(
    new THREE.CircleGeometry(ballRadius * 1.18, 22),
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.set(spawnX, -(floorY - 2), 12);
  scene.add(shadowMesh);

  fetchSession = {
    phase: 'DROPPING_BOUNCING',
    phaseTimer: 0,
    homeX,
    floorY,
    ballX: spawnX,
    ballY: spawnY,
    ballVx: initVx,
    ballVy: initVy,
    ballRadius,
    bounceCount: 0,
    squashAmt: 0,
    pickupStartX: spawnX,
    pickupStartY: floorY - ballRadius,
    biteQuacked: false,
    accentHex: palette.accent,
    ballGroup,
    shadowMesh,
  };

  appState.velX = 0;
  appState.velY = 0;
  appState.walkDir = spawnX >= appState.posX ? 1 : -1;
  appState.setState('ALERT');
  appState.setExpression('surprised', 1.6);
  playWhooshSound(spawnX);
  spawnParticles(spawnX, spawnY, 8, palette.accent);
  speak('Ơ kìa quả bóng rơi! Đợi tớ chạy ra ngoạm mang về nhé!');
  return true;
}

function stepBallFloorPhysics(st: FetchBallSession, dt: number, s: number, wallMin: number, wallMax: number) {
  const gravity = 1580 * s;
  const floorContactY = st.floorY - st.ballRadius;

  if (st.ballY < floorContactY - 0.5 || Math.abs(st.ballVy) > 1) {
    st.ballVy += gravity * dt;
  }

  st.ballX += st.ballVx * dt;
  st.ballY += st.ballVy * dt;

  // Screen edge elastic bounce
  if (st.ballX < wallMin) {
    st.ballX = wallMin;
    st.ballVx = Math.abs(st.ballVx) * 0.64;
    spawnParticles(st.ballX, st.ballY, 4, st.accentHex);
  } else if (st.ballX > wallMax) {
    st.ballX = wallMax;
    st.ballVx = -Math.abs(st.ballVx) * 0.64;
    spawnParticles(st.ballX, st.ballY, 4, st.accentHex);
  }

  // Floor bounce & rolling friction
  if (st.ballY >= floorContactY) {
    st.ballY = floorContactY;
    if (st.ballVy > 135 * s) {
      st.ballVy = -st.ballVy * 0.6;
      st.ballVx *= 0.88;
      st.bounceCount++;
      st.squashAmt = Math.min(0.28, st.ballVy < 0 ? Math.abs(st.ballVy) / (1500 * s) : 0.2);
      if (st.bounceCount <= 3) {
        playJumpSound(st.ballX);
        spawnParticles(st.ballX, st.floorY - 4, 5, st.accentHex);
      }
    } else {
      st.ballVy = 0;
      // Smooth rolling deceleration across the floor
      const frictionRate = st.phase === 'DROPPING_BOUNCING' ? 2.05 : 3.2;
      st.ballVx *= Math.exp(-frictionRate * dt);
      if (Math.abs(st.ballVx) < 8) {
        st.ballVx = 0;
      }
    }
  }

  // Physical rolling spin without slipping: dTheta = dx / r
  st.ballGroup.rotation.z -= (st.ballVx * dt) / Math.max(8, st.ballRadius);
  st.ballGroup.rotation.x += (Math.abs(st.ballVx) * dt) / (st.ballRadius * 4.5);

  // Spring squash-and-stretch back to sphere
  st.squashAmt = Math.max(0, st.squashAmt - dt * 2.6);
  const sx = 1 + st.squashAmt;
  const sy = 1 - st.squashAmt * 0.85;
  st.ballGroup.scale.set(sx, sy, sx);
}

export function updateFetchBall3D(delta: number, elapsed: number) {
  if (!fetchSession) return;
  if (
    appState.state === 'DRAGGING' ||
    isP2pSessionActive() ||
    appState.isEdgePeekMode ||
    appState.isMigratedOut
  ) {
    cancelFetchBall3D();
    return;
  }

  const st = fetchSession;
  const dt = Math.min(0.05, Math.max(0.001, delta));
  const s = appState.modelScale || 1.0;
  const w = appState.W || window.innerWidth || 1920;
  const wallMin = 56 + st.ballRadius;
  const wallMax = Math.max(wallMin + 100, w - 56 - st.ballRadius);

  st.phaseTimer += dt;
  // Keep duck anchored cleanly to floor height
  appState.posY += (st.floorY - appState.posY) * Math.min(1, dt * 12);

  if (st.phase === 'DROPPING_BOUNCING') {
    stepBallFloorPhysics(st, dt, s, wallMin, wallMax);
    appState.walkDir = st.ballX >= appState.posX ? 1 : -1;
    appState.setState('ALERT');

    const floorContactY = st.floorY - st.ballRadius;
    const onFloor = st.ballY >= floorContactY - 2 && Math.abs(st.ballVy) < 20;
    const readyToChase =
      (st.bounceCount >= 1 && onFloor && Math.abs(st.ballVx) < 115 * s) ||
      (st.bounceCount >= 2 && st.phaseTimer >= 1.15) ||
      st.phaseTimer >= 2.1;

    if (readyToChase) {
      st.phase = 'RUNNING_TO_BALL';
      st.phaseTimer = 0;
      appState.setExpression('happy', 4.0);
    }
  } else if (st.phase === 'RUNNING_TO_BALL') {
    stepBallFloorPhysics(st, dt, s, wallMin, wallMax);

    const dx = st.ballX - appState.posX;
    const dir = dx >= 0 ? 1 : -1;
    const stopOffset = 34 * s;
    const dist = Math.abs(dx);

    appState.walkDir = dir;
    appState.setState('WALKING');

    if (dist > stopOffset) {
      const runSpeed = 355 * s;
      const step = Math.min(dist - stopOffset, runSpeed * dt);
      appState.posX = THREE.MathUtils.clamp(appState.posX + dir * step, 55, w - 55);
      // Lively running bounce
      appState.squashY = 1 + Math.abs(Math.sin(elapsed * 16)) * 0.06;
      appState.squashX = 1 - Math.abs(Math.sin(elapsed * 16)) * 0.04;
    } else {
      st.ballVx = 0;
      st.ballVy = 0;
      st.pickupStartX = st.ballX;
      st.pickupStartY = st.ballY;
      st.biteQuacked = false;
      st.phase = 'BITE_PICKUP';
      st.phaseTimer = 0;
      appState.setState('IDLE');
      setRealMicroDuckJawOverride(0.46);
    }
  } else if (st.phase === 'BITE_PICKUP') {
    const dur = 0.48;
    const u = Math.min(1, st.phaseTimer / dur);
    const beak = getBeakScreenPos(s);

    // Dip duck slightly on scoop then lift upright
    const dip = Math.sin(u * Math.PI);
    appState.squashY = 1 - dip * 0.14;
    appState.squashX = 1 + dip * 0.1;

    if (u < 0.42) {
      // Open beak & lean toward ball on ground
      setRealMicroDuckJawOverride(0.46);
      const t = u / 0.42;
      st.ballX = THREE.MathUtils.lerp(st.pickupStartX, beak.x, t * 0.25);
      st.ballY = THREE.MathUtils.lerp(st.pickupStartY, beak.y, t * 0.25);
    } else {
      // Clamp beak around the ball & lift it smoothly into mouth!
      if (!st.biteQuacked) {
        st.biteQuacked = true;
        setRealMicroDuckJawOverride(0.24);
        playDuckQuackSound(appState.posX);
        spawnParticles(st.ballX, st.ballY, 9, st.accentHex);
      }
      const t = (u - 0.42) / 0.58;
      const ease = 1 - Math.pow(1 - t, 3);
      st.ballX = THREE.MathUtils.lerp(st.pickupStartX, beak.x, ease);
      st.ballY = THREE.MathUtils.lerp(st.pickupStartY, beak.y, ease);
    }
    st.ballGroup.scale.setScalar(1);

    if (u >= 1) {
      st.phase = 'RETURNING_HOME';
      st.phaseTimer = 0;
      appState.setExpression('happy', 4.5);
    }
  } else if (st.phase === 'RETURNING_HOME') {
    const dx = st.homeX - appState.posX;
    const dist = Math.abs(dx);
    const dir = dx >= 0 ? 1 : -1;
    appState.walkDir = dir;
    appState.setState('WALKING');
    setRealMicroDuckJawOverride(0.24);

    if (dist > 8) {
      const trotSpeed = 275 * s;
      const step = Math.min(dist, trotSpeed * dt);
      appState.posX = THREE.MathUtils.clamp(appState.posX + dir * step, 55, w - 55);
      appState.squashY = 1 + Math.abs(Math.sin(elapsed * 13.5)) * 0.05;
      appState.squashX = 1 - Math.abs(Math.sin(elapsed * 13.5)) * 0.03;
    }

    // Keep ball locked smoothly in the duck's beak while trotting home
    const beak = getBeakScreenPos(s);
    st.ballX = beak.x;
    st.ballY = beak.y + Math.sin(elapsed * 13.5) * 2.2 * s;
    st.ballGroup.scale.setScalar(1);

    if (dist <= 8 || st.phaseTimer > 5.0) {
      st.phase = 'VANISH_CELEBRATE';
      st.phaseTimer = 0;
      appState.setState('IDLE');
      appState.setExpression('happy', 2.8);
      appState.changeMood(5);
      setRealMicroDuckJawOverride(0.0);
      playSuccessChimeSound(appState.posX);
      spawnParticles(st.ballX, st.ballY, 16, st.accentHex);
      spawnShockwave(st.ballX, st.ballY, st.accentHex);
    }
  } else if (st.phase === 'VANISH_CELEBRATE') {
    const dur = 0.42;
    const u = Math.min(1, st.phaseTimer / dur);
    const scaleOut = Math.max(0.001, 1 - u * u);
    st.ballGroup.scale.setScalar(scaleOut);
    st.ballGroup.rotation.y += dt * 10;
    st.ballY -= dt * 32 * s;

    appState.squashY = 1 + Math.sin(u * Math.PI) * 0.14;
    appState.squashX = 1 - Math.sin(u * Math.PI) * 0.08;

    if (u >= 1) {
      cancelFetchBall3D();
      appState.squashX = 1;
      appState.squashY = 1;
      appState.setState('IDLE');
      return;
    }
  }

  // Sync ball & dynamic ground contact shadow in Three.js world coordinates (y_three = -y_screen)
  st.ballGroup.position.set(st.ballX, -st.ballY, 18);

  const heightAboveFloor = Math.max(0, st.floorY - st.ballRadius - st.ballY);
  const shFactor = THREE.MathUtils.clamp(1 - heightAboveFloor / (360 * s), 0.28, 1.0);
  const vanishFade =
    st.phase === 'VANISH_CELEBRATE' ? Math.max(0, 1 - st.phaseTimer / 0.42) : 1;
  st.shadowMesh.position.set(st.ballX, -(st.floorY - 2), 12);
  st.shadowMesh.scale.setScalar(shFactor * vanishFade);
  (st.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.36 * shFactor * vanishFade;
}
