/**
 * territoryWeaponVfx3d.ts - Avengers-Style Cinematic 3D Weapon VFX for Bảo Vệ Lãnh Thổ
 *
 * Signature multi-layered 3D effects per weapon:
 * 1. Iron Man Gauntlet: Arc Reactor charge rings -> Sustained multi-layer Repulsor / Golden Unibeam laser + sonic rings
 * 2. Thor Mjolnir: Swirling thunder cloud -> Multi-branch jagged 3D sky lightning bolts + Bifrost energy pillar
 * 3. Captain America Shield: Full 3D red-white-blue Vibranium shield boomerang + kinetic trail rings + aerial ricochet
 * 4. Spider-Man Web Shooter: Twin taut spiraling 3D web strands + sticky 3D spider-web cocoon net on enemy + yank slam
 * 5. Thanos Infinity Gauntlet: 6 orbiting glowing 3D Infinity Stones + cosmic vortex beams + Golden Snap expansion sphere + dust
 * 6. Cyber Energy Sword: Giant sweeping 3D neon crescent slash arcs + crossed X-Slash Omega finisher
 */
import * as THREE from 'three';
import { scene } from './scene';
import { spawnParticles, spawnShockwave } from './particles';
import { disposeObject3D } from './threeDispose';

interface TimedVfxItem {
  obj: THREE.Object3D;
  age: number;
  maxAge: number;
  update: (item: TimedVfxItem, dt: number, elapsed: number, u: number, ctx: TerritoryVfxStepCtx) => void;
}

export interface TerritoryVfxStepCtx {
  heroX: number;
  heroY: number;
  intruderX: number;
  intruderY: number;
  scale: number;
  onImpact?: (knockDir: number, heavy: boolean, liftUp?: number) => void;
}

const activeFx: TimedVfxItem[] = [];

function registerFx(
  obj: THREE.Object3D,
  maxAge: number,
  update: TimedVfxItem['update']
): void {
  scene.add(obj);
  activeFx.push({ obj, age: 0, maxAge, update });
}

function setGroupOpacity(root: THREE.Object3D, opacity: number): void {
  root.traverse((ch) => {
    if (ch instanceof THREE.Mesh || ch instanceof THREE.Line) {
      const mat = ch.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if ('opacity' in m) {
            (m as THREE.Material & { opacity: number }).opacity = opacity;
          }
        }
      } else if (mat && 'opacity' in mat) {
        (mat as THREE.Material & { opacity: number }).opacity = opacity;
      }
    }
  });
}

function addAdditiveMat(color: number, opacity = 0.92): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/* ============================================================================
 * 0. HERO CHARGE AURA (ground energy halo under hero matched to weapon)
 * ========================================================================== */
export function spawnHeroChargeAuraFx(
  color: number,
  accentColor: number,
  durationSec: number,
  scale: number
): void {
  const grp = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.RingGeometry(24 * scale, 31 * scale, 36),
    addAdditiveMat(color, 0.72)
  );
  outer.rotation.x = Math.PI * 0.42;

  const inner = new THREE.Mesh(
    new THREE.RingGeometry(14 * scale, 18 * scale, 6),
    addAdditiveMat(accentColor, 0.85)
  );
  inner.rotation.x = Math.PI * 0.42;

  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(24 * scale, 28 * scale, 95 * scale, 20, 1, true),
    addAdditiveMat(color, 0.16)
  );
  pillar.position.y = 48 * scale;

  grp.add(outer, inner, pillar);
  registerFx(grp, durationSec, (item, _dt, elapsed, u, ctx) => {
    item.obj.position.set(ctx.heroX, -ctx.heroY + 4 * ctx.scale, 8);
    outer.rotation.z = elapsed * 3.4;
    inner.rotation.z = -elapsed * 5.2;
    const env = u < 0.12 ? u / 0.12 : u > 0.82 ? (1 - u) / 0.18 : 1;
    const pulse = 0.94 + Math.sin(elapsed * 14) * 0.1;
    outer.scale.setScalar(pulse * (0.85 + 0.25 * env));
    inner.scale.setScalar((1.08 - Math.sin(elapsed * 14) * 0.08) * env);
    pillar.scale.set(pulse, 0.75 + 0.35 * env, pulse);
    (outer.material as THREE.MeshBasicMaterial).opacity = 0.72 * env;
    (inner.material as THREE.MeshBasicMaterial).opacity = 0.85 * env;
    (pillar.material as THREE.MeshBasicMaterial).opacity = 0.16 * env;
  });
}

/* ============================================================================
 * 1. IRON MAN GAUNTLET: ARC REACTOR CHARGE + SUSTAINED REPULSOR / UNIBEAM LASER
 * ========================================================================== */
export function spawnIronManChargeFx(dir: number, durationSec: number, scale: number): void {
  const grp = new THREE.Group();
  const ring1 = new THREE.Mesh(
    new THREE.RingGeometry(16 * scale, 20 * scale, 28),
    addAdditiveMat(0x38bdf8, 0.9)
  );
  const ring2 = new THREE.Mesh(
    new THREE.RingGeometry(9 * scale, 12.5 * scale, 6),
    addAdditiveMat(0xe0f2fe, 0.95)
  );
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(6.5 * scale, 14, 12),
    addAdditiveMat(0xffffff, 0.95)
  );
  grp.add(ring1, ring2, core);

  registerFx(grp, durationSec, (item, _dt, elapsed, u, ctx) => {
    const mx = ctx.heroX + dir * 28 * ctx.scale;
    const my = ctx.heroY - 82 * ctx.scale;
    item.obj.position.set(mx, -my, 24);
    const collapse = 1.35 - u * 0.75;
    ring1.scale.setScalar(collapse);
    ring1.rotation.z = elapsed * 9;
    ring2.scale.setScalar(collapse * 0.88);
    ring2.rotation.z = -elapsed * 13;
    core.scale.setScalar(0.5 + u * 1.25);
    const alpha = u < 0.8 ? 0.95 : (1 - u) / 0.2;
    setGroupOpacity(item.obj, alpha);
  });
}

export function spawnIronManRepulsorBeamFx(
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  isFinisher: boolean,
  scale: number
): void {
  const grp = new THREE.Group();
  const dx = targetX - startX;
  const dy = targetY - startY;
  const dist = Math.max(40, Math.hypot(dx, dy));
  const angle = Math.atan2(-dy, dx);

  const coreR = (isFinisher ? 8.5 : 4.6) * scale;
  const sheathR = (isFinisher ? 20.0 : 11.5) * scale;
  const primaryCol = isFinisher ? 0xfacc15 : 0x38bdf8;
  const sheathCol = isFinisher ? 0x38bdf8 : 0x0ea5e9;

  // Inner white-hot laser core
  const coreGeo = new THREE.CylinderGeometry(coreR, coreR * 0.85, dist, 12, 1, false);
  coreGeo.rotateZ(-Math.PI / 2);
  coreGeo.translate(dist * 0.5, 0, 0);
  const coreMesh = new THREE.Mesh(coreGeo, addAdditiveMat(0xffffff, 0.98));

  // Outer plasma sheath
  const sheathGeo = new THREE.CylinderGeometry(sheathR, sheathR * 0.75, dist, 14, 1, true);
  sheathGeo.rotateZ(-Math.PI / 2);
  sheathGeo.translate(dist * 0.5, 0, 0);
  const sheathMesh = new THREE.Mesh(sheathGeo, addAdditiveMat(primaryCol, 0.62));

  // Wide energy halo glow
  const haloGeo = new THREE.CylinderGeometry(sheathR * 1.65, sheathR * 1.15, dist, 12, 1, true);
  haloGeo.rotateZ(-Math.PI / 2);
  haloGeo.translate(dist * 0.5, 0, 0);
  const haloMesh = new THREE.Mesh(haloGeo, addAdditiveMat(sheathCol, 0.28));

  // Muzzle starburst sphere
  const muzzle = new THREE.Mesh(
    new THREE.SphereGeometry((isFinisher ? 18 : 11) * scale, 14, 12),
    addAdditiveMat(0xffffff, 0.95)
  );

  // Impact detonation flare at enemy
  const flare = new THREE.Mesh(
    new THREE.SphereGeometry((isFinisher ? 26 : 16) * scale, 14, 12),
    addAdditiveMat(primaryCol, 0.92)
  );
  flare.position.set(dist, 0, 0);

  // Sonic rings traveling along the beam
  const rings: THREE.Mesh[] = [];
  const ringCount = isFinisher ? 4 : 2;
  for (let i = 0; i < ringCount; i++) {
    const r = new THREE.Mesh(
      new THREE.RingGeometry(sheathR * 0.75, sheathR * 1.15, 22),
      addAdditiveMat(i % 2 === 0 ? 0xffffff : primaryCol, 0.85)
    );
    r.rotation.y = Math.PI / 2;
    r.position.set((dist * (i + 0.4)) / ringCount, 0, 0);
    grp.add(r);
    rings.push(r);
  }

  grp.add(haloMesh, sheathMesh, coreMesh, muzzle, flare);
  grp.position.set(startX, -startY, 24);
  grp.rotation.z = angle;

  spawnParticles(targetX, targetY, isFinisher ? 28 : 16, primaryCol);
  spawnParticles(targetX, targetY, isFinisher ? 16 : 8, 0xffffff);
  spawnShockwave(targetX, targetY, primaryCol);
  if (isFinisher) {
    spawnShockwave(targetX, targetY, 0x38bdf8);
    spawnShockwave(startX, startY, 0xfacc15);
  }

  const dur = isFinisher ? 0.54 : 0.34;
  registerFx(grp, dur, (_item, _dt, elapsed, u) => {
    const env = u < 0.14 ? u / 0.14 : Math.pow(1 - (u - 0.14) / 0.86, 1.35);
    const flicker = 0.88 + Math.sin(elapsed * 68) * 0.18;
    const widthScale = env * flicker;
    coreMesh.scale.set(1, Math.max(0.05, widthScale), Math.max(0.05, widthScale));
    sheathMesh.scale.set(1, Math.max(0.05, widthScale * 1.1), Math.max(0.05, widthScale * 1.1));
    haloMesh.scale.set(1, Math.max(0.05, widthScale * 1.2), Math.max(0.05, widthScale * 1.2));
    muzzle.scale.setScalar(Math.max(0.1, (1.2 - u * 0.5) * env));
    flare.scale.setScalar(Math.max(0.1, (0.85 + u * 1.35) * env));

    for (let i = 0; i < rings.length; i++) {
      const rp = (u * 1.7 + i / rings.length) % 1;
      rings[i].position.x = dist * rp;
      rings[i].scale.setScalar(0.65 + rp * 1.45);
      (rings[i].material as THREE.MeshBasicMaterial).opacity = env * 0.85;
    }

    (coreMesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, env * 1.1);
    (sheathMesh.material as THREE.MeshBasicMaterial).opacity = env * 0.65;
    (haloMesh.material as THREE.MeshBasicMaterial).opacity = env * 0.3;
    (muzzle.material as THREE.MeshBasicMaterial).opacity = env * 0.95;
    (flare.material as THREE.MeshBasicMaterial).opacity = env * 0.92;
  });
}

/* ============================================================================
 * 2. THOR MJOLNIR: STORM CLOUD + JAGGED BRANCHING SKY LIGHTNING + BIFROST PILLAR
 * ========================================================================== */
function createJaggedBoltSegments(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  segments: number,
  jitterPx: number,
  thickness: number,
  color: number,
  glowColor: number
): THREE.Group {
  const grp = new THREE.Group();
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    const bx = x0 + (x1 - x0) * f;
    const by = y0 + (y1 - y0) * f;
    const edgeFade = i === 0 || i === segments ? 0 : Math.sin(f * Math.PI);
    pts.push([
      bx + (Math.random() - 0.5) * 2 * jitterPx * edgeFade,
      by + (Math.random() - 0.5) * 0.4 * jitterPx * edgeFade,
    ]);
  }

  const coreMat = addAdditiveMat(color, 0.98);
  const glowMat = addAdditiveMat(glowColor, 0.48);

  const addSeg = (ax: number, ay: number, bx: number, by: number, r: number, mat: THREE.MeshBasicMaterial) => {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.max(2, Math.hypot(dx, dy));
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.82, len, 6), mat);
    mesh.position.set((ax + bx) * 0.5, -((ay + by) * 0.5), 25);
    mesh.rotation.z = Math.atan2(-dy, dx) - Math.PI / 2;
    grp.add(mesh);
  };

  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    addSeg(ax, ay, bx, by, thickness, coreMat);
    addSeg(ax, ay, bx, by, thickness * 2.7, glowMat);

    // Forked side branches for authentic lightning silhouette
    if (i >= 1 && i <= pts.length - 3 && Math.random() < 0.58) {
      const sideSign = Math.random() < 0.5 ? -1 : 1;
      const fx = bx + sideSign * (24 + Math.random() * 38);
      const fy = by + 26 + Math.random() * 44;
      const mx = (bx + fx) * 0.5 + sideSign * 10;
      const my = (by + fy) * 0.5;
      addSeg(bx, by, mx, my, thickness * 0.58, coreMat);
      addSeg(mx, my, fx, fy, thickness * 0.35, glowMat);
    }
  }
  return grp;
}

export function spawnThorStormCloudFx(durationSec: number, scale: number): void {
  const grp = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0x1e293b,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const rimMat = addAdditiveMat(0x38bdf8, 0.52);

  for (let i = 0; i < 6; i++) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry((22 + (i % 3) * 9) * scale, 12, 10),
      cloudMat
    );
    puff.scale.set(1.4, 0.55, 0.7);
    puff.position.set(((i - 2.5) * 24) * scale, ((i % 2) * 8) * scale, (i % 2) * 4);
    grp.add(puff);
  }
  const stormRing = new THREE.Mesh(
    new THREE.RingGeometry(34 * scale, 48 * scale, 28),
    rimMat
  );
  stormRing.rotation.x = Math.PI * 0.44;
  stormRing.position.y = -6 * scale;
  grp.add(stormRing);

  registerFx(grp, durationSec, (item, _dt, elapsed, u, ctx) => {
    const topY = Math.max(44, ctx.intruderY - 260 * ctx.scale);
    item.obj.position.set(ctx.intruderX, -topY, 16);
    stormRing.rotation.z = elapsed * 4.5;
    const env = u < 0.14 ? u / 0.14 : u > 0.8 ? (1 - u) / 0.2 : 1;
    cloudMat.opacity = 0.78 * env;
    rimMat.opacity = (0.35 + Math.abs(Math.sin(elapsed * 22)) * 0.48) * env;
  });
}

export function spawnThorLightningStrikeFx(
  heroX: number,
  heroY: number,
  targetX: number,
  targetY: number,
  isFinisher: boolean,
  scale: number
): void {
  const grp = new THREE.Group();
  const skyY = Math.max(10, targetY - 340 * scale);
  const boltCount = isFinisher ? 3 : 1;

  for (let b = 0; b < boltCount; b++) {
    const spread = b === 0 ? 0 : (b === 1 ? -46 : 46) * scale;
    const bolt = createJaggedBoltSegments(
      targetX + spread * 1.25,
      skyY,
      targetX + spread * 0.22,
      targetY,
      9,
      (isFinisher ? 34 : 26) * scale,
      (isFinisher ? 4.4 : 3.2) * scale,
      0xffffff,
      0x38bdf8
    );
    grp.add(bolt);
  }

  // Arc lightning linking Mjolnir hammer in hero's hand to the strike zone!
  const hammerArc = createJaggedBoltSegments(
    heroX,
    heroY - 95 * scale,
    targetX,
    targetY - 28 * scale,
    6,
    22 * scale,
    2.4 * scale,
    0xe0f2fe,
    0x60a5fa
  );
  grp.add(hammerArc);

  // Glowing Bifrost vertical light column on finisher
  let bifrost: THREE.Mesh | null = null;
  if (isFinisher) {
    const colH = Math.max(220, targetY - skyY + 40);
    bifrost = new THREE.Mesh(
      new THREE.CylinderGeometry(36 * scale, 48 * scale, colH, 18, 1, true),
      addAdditiveMat(0x38bdf8, 0.44)
    );
    bifrost.position.set(targetX, -(skyY + colH * 0.5), 22);
    grp.add(bifrost);
  }

  // Ground electric crater ring
  const crater = new THREE.Mesh(
    new THREE.RingGeometry(10 * scale, 22 * scale, 28),
    addAdditiveMat(0xe0f2fe, 0.92)
  );
  crater.rotation.x = Math.PI * 0.42;
  crater.position.set(targetX, -targetY + 6 * scale, 20);
  grp.add(crater);

  spawnParticles(targetX, targetY, isFinisher ? 32 : 18, 0x38bdf8);
  spawnParticles(targetX, targetY - 25 * scale, isFinisher ? 20 : 10, 0xffffff);
  spawnShockwave(targetX, targetY, 0x38bdf8);
  if (isFinisher) {
    spawnShockwave(targetX, targetY - 12 * scale, 0xe0f2fe);
  }

  const dur = isFinisher ? 0.62 : 0.36;
  registerFx(grp, dur, (item, _dt, elapsed, u) => {
    const flash = u < 0.2 ? 1.0 : Math.pow(1 - (u - 0.2) / 0.8, 1.5);
    const flicker = Math.sin(elapsed * 95) > -0.35 ? 1 : 0.45;
    setGroupOpacity(item.obj, flash * flicker);
    crater.scale.setScalar(0.8 + u * (isFinisher ? 3.4 : 2.2));
    if (bifrost) {
      bifrost.scale.set(1.15 - u * 0.55, 1, 1.15 - u * 0.55);
      (bifrost.material as THREE.MeshBasicMaterial).opacity = flash * 0.42;
    }
  });
}

/* ============================================================================
 * 3. CAPTAIN AMERICA SHIELD: 3D RED-WHITE-BLUE VIBRANIUM BOOMERANG + RICOCHET
 * ========================================================================== */
function build3DVibraniumShieldMesh(scale: number): THREE.Group {
  const g = new THREE.Group();
  const r = 18 * scale;
  const outerRed = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.78, r, 32),
    new THREE.MeshBasicMaterial({ color: 0xdc2626, side: THREE.DoubleSide })
  );
  const silverRing = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.58, r * 0.78, 32),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
  );
  const innerRed = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.40, r * 0.58, 32),
    new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
  );
  const blueCore = new THREE.Mesh(
    new THREE.CircleGeometry(r * 0.40, 24),
    new THREE.MeshBasicMaterial({ color: 0x1d4ed8, side: THREE.DoubleSide })
  );
  const star = new THREE.Mesh(
    new THREE.CircleGeometry(r * 0.24, 5),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  star.position.z = 0.6;
  const aura = new THREE.Mesh(
    new THREE.RingGeometry(r * 1.02, r * 1.32, 32),
    addAdditiveMat(0x38bdf8, 0.72)
  );
  g.add(outerRed, silverRing, innerRed, blueCore, star, aura);
  g.rotation.x = 0.58; // Angled frisbee silhouette so all red-white-blue rings are super visible!
  return g;
}

export function spawnCapShieldBoomerangFx(
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  isFinisher: boolean,
  scale: number,
  onImpact?: (knockDir: number, heavy: boolean, liftUp?: number) => void
): void {
  const shield = build3DVibraniumShieldMesh(isFinisher ? scale * 1.22 : scale);
  shield.position.set(startX, -startY, 26);

  let hit1Fired = false;
  let hit2Fired = false;
  let trailAcc = 0;
  const dir = targetX >= startX ? 1 : -1;

  const dur = isFinisher ? 0.72 : 0.48;
  registerFx(shield, dur, (item, dt, _elapsed, u, ctx) => {
    const hx = ctx.heroX + dir * 24 * ctx.scale;
    const hy = ctx.heroY - 78 * ctx.scale;
    const tx = ctx.intruderX;
    const ty = targetY;

    let px = hx;
    let py = hy;
    if (!isFinisher) {
      // Fast outgoing strike (0..0.46), clang rebound, curved boomerang return (0.46..1.0)
      if (u < 0.46) {
        const f = u / 0.46;
        px = THREE.MathUtils.lerp(hx, tx, f);
        py = THREE.MathUtils.lerp(hy, ty, f) - Math.sin(f * Math.PI) * 24 * ctx.scale;
      } else {
        if (!hit1Fired) {
          hit1Fired = true;
          spawnParticles(tx, ty, 18, 0x38bdf8);
          spawnParticles(tx, ty, 12, 0xef4444);
          spawnShockwave(tx, ty, 0xef4444);
          spawnShockwave(tx, ty, 0x38bdf8);
          onImpact?.(dir, false, 18);
        }
        const f = (u - 0.46) / 0.54;
        px = THREE.MathUtils.lerp(tx, hx, f);
        py = THREE.MathUtils.lerp(ty, hy, f) - Math.sin(f * Math.PI) * 56 * ctx.scale;
      }
    } else {
      // Finisher: Hit #1 -> Sky Ricochet -> Diving Slam Hit #2 -> Boomerang Return!
      if (u < 0.28) {
        const f = u / 0.28;
        px = THREE.MathUtils.lerp(hx, tx, f);
        py = THREE.MathUtils.lerp(hy, ty, f);
      } else if (u < 0.56) {
        if (!hit1Fired) {
          hit1Fired = true;
          spawnParticles(tx, ty, 18, 0xef4444);
          spawnShockwave(tx, ty, 0x3b82f6);
          onImpact?.(dir, false, 34);
        }
        const f = (u - 0.28) / 0.28;
        px = tx + dir * Math.sin(f * Math.PI) * 44 * ctx.scale;
        py = ty - Math.sin(f * Math.PI) * 145 * ctx.scale;
      } else if (u < 0.72) {
        if (!hit2Fired) {
          hit2Fired = true;
          spawnParticles(tx, ty, 30, 0x38bdf8);
          spawnParticles(tx, ty, 22, 0xef4444);
          spawnParticles(tx, ty, 16, 0xffffff);
          spawnShockwave(tx, ty, 0xef4444);
          spawnShockwave(tx, ty, 0xffffff);
          spawnShockwave(tx, ty, 0x3b82f6);
          onImpact?.(dir, true, 52);
        }
        const f = (u - 0.56) / 0.16;
        px = THREE.MathUtils.lerp(tx, hx, f * 0.35);
        py = ty - Math.sin(f * Math.PI) * 35 * ctx.scale;
      } else {
        const f = (u - 0.72) / 0.28;
        px = THREE.MathUtils.lerp(tx * 0.65 + hx * 0.35, hx, f);
        py = THREE.MathUtils.lerp(ty, hy, f) - Math.sin(f * Math.PI) * 38 * ctx.scale;
      }
    }

    item.obj.position.set(px, -py, 26);
    item.obj.rotation.z += dt * 30;

    // Kinetic afterimage trail sparks
    trailAcc += dt;
    if (trailAcc >= 0.032) {
      trailAcc = 0;
      spawnParticles(px, py, 2, Math.random() < 0.5 ? 0xef4444 : 0x38bdf8);
    }
  });
}

/* ============================================================================
 * 4. SPIDER-MAN WEB SHOOTER: TWIN TAUT WEB STRANDS + 3D SPIDER-WEB COCOON NET
 * ========================================================================== */
function buildSpiderWebNetMesh(radius: number): THREE.Group {
  const g = new THREE.Group();
  const webMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Concentric octagonal spider-web rings
  for (const frac of [0.38, 0.68, 1.0]) {
    const r = radius * frac;
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 1.3, r + 1.3, 8), webMat);
    g.add(ring);
  }
  // 8 radial web spokes
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.05, 1.7), webMat);
    spoke.rotation.z = ang;
    g.add(spoke);
  }
  return g;
}

export function spawnSpiderWebAttackFx(
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  isFinisher: boolean,
  scale: number
): void {
  const grp = new THREE.Group();
  const dx = targetX - startX;
  const dy = targetY - startY;
  const dist = Math.max(30, Math.hypot(dx, dy));
  const angle = Math.atan2(-dy, dx);

  // Twin taut spiraling white web strands from hero wrist to intruder
  const strandMat = addAdditiveMat(0xf8fafc, 0.95);
  for (const off of [-4.5, 4.5]) {
    const geo = new THREE.CylinderGeometry(1.7 * scale, 1.4 * scale, dist, 6);
    geo.rotateZ(-Math.PI / 2);
    geo.translate(dist * 0.5, off * scale, 0);
    const strand = new THREE.Mesh(geo, strandMat);
    grp.add(strand);
  }
  // Elastic web zigzag cross-ties along strands
  for (let i = 1; i <= 5; i++) {
    const tie = new THREE.Mesh(
      new THREE.PlaneGeometry(11 * scale, 1.6 * scale),
      strandMat
    );
    tie.position.set((dist * i) / 6, 0, 1);
    tie.rotation.z = i % 2 === 0 ? 0.65 : -0.65;
    grp.add(tie);
  }
  grp.position.set(startX, -startY, 24);
  grp.rotation.z = angle;

  registerFx(grp, isFinisher ? 0.56 : 0.38, (item, _dt, _elapsed, u) => {
    const shootIn = Math.min(1, u / 0.24);
    const fadeOut = u > 0.68 ? (1 - u) / 0.32 : 1;
    item.obj.scale.set(shootIn, 1, 1);
    setGroupOpacity(item.obj, fadeOut * 0.95);
  });

  // Sticky 3D Spider-Web Net cocoon snapping right onto the intruder!
  const webNet = buildSpiderWebNetMesh((isFinisher ? 44 : 32) * scale);
  webNet.position.set(targetX, -targetY, 26);
  spawnParticles(targetX, targetY, isFinisher ? 26 : 14, 0xf8fafc);
  spawnShockwave(targetX, targetY, 0xe2e8f0);

  registerFx(webNet, isFinisher ? 1.15 : 0.85, (item, _dt, _elapsed, u, ctx) => {
    item.obj.position.set(ctx.intruderX, -targetY, 26);
    const pop = u < 0.16 ? 0.25 + (u / 0.16) * 0.9 : 1.15 - u * 0.12;
    item.obj.scale.setScalar(pop);
    item.obj.rotation.z = (isFinisher ? 0.4 : -0.25) + u * (isFinisher ? 4.2 : 0.8);
    const alpha = u > 0.7 ? (1 - u) / 0.3 : 0.92;
    setGroupOpacity(item.obj, alpha);
  });
}

/* ============================================================================
 * 5. THANOS INFINITY GAUNTLET: 6 ORBITING STONES + COSMIC BEAM + GOLDEN SNAP
 * ========================================================================== */
const INFINITY_STONE_COLORS = [
  0x3b82f6, // Space (Blue)
  0xef4444, // Reality (Red)
  0xa855f7, // Power (Purple)
  0xf97316, // Soul (Orange)
  0x22c55e, // Time (Green)
  0xfacc15, // Mind (Yellow)
];

export function spawnThanosOrbitingStonesFx(durationSec: number, scale: number): void {
  const grp = new THREE.Group();
  const stones: THREE.Mesh[] = [];
  const halos: THREE.Mesh[] = [];

  for (let i = 0; i < 6; i++) {
    const col = INFINITY_STONE_COLORS[i];
    const stone = new THREE.Mesh(
      new THREE.OctahedronGeometry(6.8 * scale, 0),
      addAdditiveMat(col, 0.98)
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(11.5 * scale, 10, 10),
      addAdditiveMat(col, 0.34)
    );
    stone.add(halo);
    grp.add(stone);
    stones.push(stone);
    halos.push(halo);
  }

  const cosmicRing = new THREE.Mesh(
    new THREE.RingGeometry(44 * scale, 50 * scale, 36),
    addAdditiveMat(0xfacc15, 0.52)
  );
  grp.add(cosmicRing);

  registerFx(grp, durationSec, (item, _dt, elapsed, u, ctx) => {
    item.obj.position.set(ctx.heroX, -(ctx.heroY - 78 * ctx.scale), 24);
    const orbitR = (54 - Math.sin(u * Math.PI) * 14) * ctx.scale;
    const speed = 4.2 + u * 6.5;
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + elapsed * speed;
      stones[i].position.set(
        Math.cos(ang) * orbitR,
        Math.sin(ang) * orbitR * 0.72,
        Math.sin(ang * 2) * 14
      );
      stones[i].rotation.y = elapsed * 6 + i;
      stones[i].rotation.x = elapsed * 4;
      const pulse = 0.85 + Math.sin(elapsed * 14 + i) * 0.25;
      stones[i].scale.setScalar(pulse);
    }
    cosmicRing.rotation.z = -elapsed * 3.5;
    cosmicRing.scale.setScalar(orbitR / (48 * ctx.scale));
    const alpha = u < 0.1 ? u / 0.1 : u > 0.85 ? (1 - u) / 0.15 : 1;
    setGroupOpacity(item.obj, alpha);
  });
}

export function spawnThanosInfinityStrikeFx(
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  isFinisher: boolean,
  scale: number
): void {
  const dx = targetX - startX;
  const dy = targetY - startY;
  const dist = Math.max(40, Math.hypot(dx, dy));
  const angle = Math.atan2(-dy, dx);

  // Rainbow 6-Stone Cosmic Beam
  const beamGrp = new THREE.Group();
  const beamCore = new THREE.Mesh(
    new THREE.CylinderGeometry((isFinisher ? 11 : 6) * scale, (isFinisher ? 9 : 5) * scale, dist, 12),
    addAdditiveMat(0xfef08a, 0.96)
  );
  beamCore.rotation.z = -Math.PI / 2;
  beamCore.position.x = dist * 0.5;
  beamGrp.add(beamCore);

  const outerColors = [0xa855f7, 0x3b82f6, 0xef4444];
  outerColors.forEach((col, idx) => {
    const r = (isFinisher ? 16 + idx * 7 : 10 + idx * 4.5) * scale;
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r * 0.8, dist, 10, 1, true),
      addAdditiveMat(col, 0.34)
    );
    cyl.rotation.z = -Math.PI / 2;
    cyl.position.x = dist * 0.5;
    beamGrp.add(cyl);
  });

  beamGrp.position.set(startX, -startY, 24);
  beamGrp.rotation.z = angle;

  registerFx(beamGrp, isFinisher ? 0.58 : 0.36, (item, _dt, elapsed, u) => {
    const env = u < 0.15 ? u / 0.15 : Math.pow(1 - (u - 0.15) / 0.85, 1.3);
    const pulse = 0.9 + Math.sin(elapsed * 55) * 0.18;
    item.obj.scale.set(1, Math.max(0.05, env * pulse), Math.max(0.05, env * pulse));
    setGroupOpacity(item.obj, env);
  });

  // Burst all 6 Infinity Stone colors on the intruder!
  INFINITY_STONE_COLORS.forEach((c) => spawnParticles(targetX, targetY, isFinisher ? 6 : 3, c));
  spawnShockwave(targetX, targetY, isFinisher ? 0xfacc15 : 0xa855f7);

  // FINISHER: THE SNAP — Massive Golden-Purple Expanding Distortion Sphere + 4 Rainbow Rings + Ash Dust!
  if (isFinisher) {
    const snapGrp = new THREE.Group();
    const snapSphere = new THREE.Mesh(
      new THREE.SphereGeometry(22 * scale, 22, 18),
      addAdditiveMat(0xfef08a, 0.72)
    );
    snapGrp.add(snapSphere);

    const snapRings: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const col = INFINITY_STONE_COLORS[(i * 2) % 6];
      const ring = new THREE.Mesh(
        new THREE.RingGeometry((18 + i * 7) * scale, (24 + i * 8) * scale, 36),
        addAdditiveMat(col, 0.85)
      );
      snapGrp.add(ring);
      snapRings.push(ring);
    }
    snapGrp.position.set(startX, -startY, 27);

    // Ash / disintegration dust off the intruder
    spawnParticles(targetX, targetY - 20 * scale, 24, 0x94a3b8);
    spawnParticles(targetX, targetY - 35 * scale, 18, 0xfef08a);
    spawnShockwave(targetX, targetY, 0xfef08a);
    spawnShockwave(startX, startY, 0xa855f7);

    registerFx(snapGrp, 0.68, (_item, _dt, _elapsed, u) => {
      const expand = 0.6 + Math.pow(u, 0.65) * 9.5;
      snapSphere.scale.setScalar(expand * 0.55);
      (snapSphere.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - u, 1.5) * 0.65;
      for (let i = 0; i < snapRings.length; i++) {
        snapRings[i].scale.setScalar(expand * (0.7 + i * 0.24));
        snapRings[i].rotation.z = u * (i % 2 === 0 ? 5 : -5);
        (snapRings[i].material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - u, 1.2) * 0.85;
      }
    });
  }
}

/* ============================================================================
 * 6. CYBER ENERGY SWORD: GIANT NEON CRESCENT SLASH ARCS + X-CROSS OMEGA FINISHER
 * ========================================================================== */
function buildNeonCrescentArc(radius: number, thickness: number, color: number): THREE.Group {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.RingGeometry(radius - thickness, radius, 28, 1, -Math.PI * 0.42, Math.PI * 0.84),
    addAdditiveMat(color, 0.92)
  );
  const core = new THREE.Mesh(
    new THREE.RingGeometry(radius - thickness * 0.42, radius - thickness * 0.08, 28, 1, -Math.PI * 0.36, Math.PI * 0.72),
    addAdditiveMat(0xffffff, 0.98)
  );
  g.add(outer, core);
  return g;
}

export function spawnCyberSwordSlashFx(
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  strikeIdx: number,
  isFinisher: boolean,
  isRangedUfo: boolean,
  scale: number
): void {
  const dir = targetX >= startX ? 1 : -1;
  const cx = isRangedUfo ? startX : (startX + targetX) * 0.5;
  const cy = isRangedUfo ? startY : targetY;
  const primaryCol = isFinisher ? 0xfacc15 : strikeIdx % 2 === 0 ? 0x22d3ee : 0x38bdf8;

  if (!isFinisher) {
    const slash = buildNeonCrescentArc(56 * scale, 16 * scale, primaryCol);
    slash.position.set(cx, -cy, 26);
    const startRot = (dir >= 0 ? -0.9 : Math.PI - 0.9) + (strikeIdx % 2 === 0 ? -0.45 : 0.45);
    const sweepDir = strikeIdx % 2 === 0 ? 1 : -1;
    slash.rotation.z = startRot;

    spawnParticles(targetX, targetY, 18, primaryCol);
    spawnParticles(targetX, targetY, 10, 0xffffff);
    spawnShockwave(targetX, targetY, primaryCol);

    registerFx(slash, 0.34, (item, _dt, _elapsed, u) => {
      if (isRangedUfo) {
        item.obj.position.set(
          THREE.MathUtils.lerp(startX, targetX, Math.min(1, u * 1.45)),
          -THREE.MathUtils.lerp(startY, targetY, Math.min(1, u * 1.45)),
          26
        );
      } else {
        item.obj.position.set(cx + dir * u * 34 * scale, -cy, 26);
      }
      item.obj.rotation.z = startRot + sweepDir * u * 1.75;
      item.obj.scale.setScalar(0.75 + u * 0.72);
      setGroupOpacity(item.obj, Math.pow(1 - u, 1.15));
    });
  } else {
    // OMEGA X-SLASH FINISHER: Giant crossed intersecting twin crescent blades + golden plasma wave!
    const xGrp = new THREE.Group();
    const blade1 = buildNeonCrescentArc(76 * scale, 22 * scale, 0xfacc15);
    blade1.rotation.z = 0.78;
    const blade2 = buildNeonCrescentArc(76 * scale, 22 * scale, 0x22d3ee);
    blade2.rotation.z = -0.78;

    const cross1 = new THREE.Mesh(
      new THREE.PlaneGeometry(145 * scale, 10 * scale),
      addAdditiveMat(0xffffff, 0.96)
    );
    cross1.rotation.z = 0.78;
    const cross2 = new THREE.Mesh(
      new THREE.PlaneGeometry(145 * scale, 10 * scale),
      addAdditiveMat(0x22d3ee, 0.92)
    );
    cross2.rotation.z = -0.78;

    xGrp.add(blade1, blade2, cross1, cross2);
    xGrp.position.set(targetX, -targetY, 27);

    spawnParticles(targetX, targetY, 34, 0xfacc15);
    spawnParticles(targetX, targetY, 24, 0x22d3ee);
    spawnParticles(targetX, targetY, 16, 0xffffff);
    spawnShockwave(targetX, targetY, 0xfacc15);
    spawnShockwave(targetX, targetY, 0x22d3ee);

    registerFx(xGrp, 0.56, (item, _dt, _elapsed, u) => {
      const pop = u < 0.2 ? 0.35 + (u / 0.2) * 0.95 : 1.3 + (u - 0.2) * 0.65;
      item.obj.scale.setScalar(pop);
      item.obj.rotation.z = u * 0.35 * dir;
      setGroupOpacity(item.obj, Math.pow(1 - u, 1.25));
    });
  }
}

/* ============================================================================
 * 7. ENEMY ENTRY VFX: 3D AIRDROP PLANE, TACTICAL PARACHUTE & BLACK HOLE PORTAL
 * ========================================================================== */
export function spawnAirdropPlaneFx(
  fromRight: boolean,
  flyY: number,
  screenW: number,
  durationSec: number,
  scale: number
): void {
  const grp = new THREE.Group();
  const s = scale * 1.05;
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.4 });
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const flameMat = addAdditiveMat(0xf97316, 0.92);

  // Fuselage pointing along +X
  const body = new THREE.Mesh(new THREE.CylinderGeometry(11 * s, 14 * s, 96 * s, 12), hullMat);
  body.rotation.z = -Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(11 * s, 26 * s, 12), trimMat);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 60 * s;

  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(9 * s, 12, 10), glassMat);
  cockpit.scale.set(1.7, 0.65, 0.85);
  cockpit.position.set(28 * s, 9 * s, 0);

  // Swept main wings + tail stabilizer
  const wing = new THREE.Mesh(new THREE.BoxGeometry(30 * s, 4 * s, 106 * s), hullMat);
  wing.position.set(4 * s, 2 * s, 0);
  const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(8 * s, 4.5 * s, 102 * s), trimMat);
  wingStripe.position.set(-4 * s, 2.2 * s, 0);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(22 * s, 24 * s, 4 * s), trimMat);
  tailFin.position.set(-40 * s, 16 * s, 0);
  tailFin.rotation.z = 0.25;

  // Twin glowing jet afterburners
  const flameL = new THREE.Mesh(new THREE.ConeGeometry(7 * s, 28 * s, 10), flameMat);
  flameL.rotation.z = Math.PI / 2;
  flameL.position.set(-60 * s, 0, 12 * s);
  const flameR = flameL.clone();
  flameR.position.z = -12 * s;

  grp.add(body, nose, cockpit, wing, wingStripe, tailFin, flameL, flameR);
  grp.rotation.y = fromRight ? Math.PI : 0;
  grp.rotation.x = 0.24;

  const startX = fromRight ? screenW + 170 : -170;
  const endX = fromRight ? -190 : screenW + 190;
  let trailAcc = 0;

  registerFx(grp, durationSec, (item, dt, elapsed, u) => {
    const px = THREE.MathUtils.lerp(startX, endX, u);
    const py = flyY + Math.sin(elapsed * 5.2) * 6 * s;
    item.obj.position.set(px, -py, 18);
    const flick = 0.8 + Math.sin(elapsed * 45) * 0.28;
    flameL.scale.set(1, flick, 1);
    flameR.scale.set(1, flick, 1);

    trailAcc += dt;
    if (trailAcc >= 0.045) {
      trailAcc = 0;
      const tailX = px + (fromRight ? 62 : -62) * s;
      spawnParticles(tailX, py, 2, Math.random() < 0.55 ? 0xf97316 : 0x94a3b8);
    }
  });
}

export function buildEnemyTacticalParachuteMesh(scale: number): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'enemy_tactical_parachute';

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(50 * scale, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshToonMaterial({ color: 0x18181b, side: THREE.DoubleSide })
  );
  canopy.position.set(0, 148 * scale, 0);
  grp.add(canopy);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(49 * scale, 2.6 * scale, 8, 26),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 146 * scale, 0);
  grp.add(rim);

  const stripe = new THREE.Mesh(
    new THREE.TorusGeometry(36 * scale, 2.2 * scale, 8, 22),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b })
  );
  stripe.rotation.x = Math.PI / 2;
  stripe.position.set(0, 174 * scale, 0);
  grp.add(stripe);

  const cordPts = new Float32Array([
    -44 * scale, 146 * scale, 0, -14 * scale, 84 * scale, 0,
    44 * scale, 146 * scale, 0, 14 * scale, 84 * scale, 0,
    -20 * scale, 146 * scale, 22 * scale, -12 * scale, 84 * scale, 0,
    20 * scale, 146 * scale, -22 * scale, 12 * scale, 84 * scale, 0,
  ]);
  const cordGeo = new THREE.BufferGeometry();
  cordGeo.setAttribute('position', new THREE.BufferAttribute(cordPts, 3));
  const cords = new THREE.LineSegments(cordGeo, new THREE.LineBasicMaterial({ color: 0x94a3b8 }));
  grp.add(cords);

  return grp;
}

export function spawnBlackHolePortalFx(
  portalX: number,
  portalY: number,
  durationSec: number,
  scale: number
): void {
  const grp = new THREE.Group();

  // Pitch-black event horizon core
  const core = new THREE.Mesh(
    new THREE.CircleGeometry(38 * scale, 32),
    new THREE.MeshBasicMaterial({ color: 0x020206, side: THREE.DoubleSide })
  );
  // Violet-crimson glowing accretion rings
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(36 * scale, 47 * scale, 36),
    addAdditiveMat(0xa855f7, 0.94)
  );
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(48 * scale, 62 * scale, 36),
    addAdditiveMat(0xe11d48, 0.72)
  );
  const warpRing = new THREE.Mesh(
    new THREE.RingGeometry(60 * scale, 68 * scale, 8),
    addAdditiveMat(0x38bdf8, 0.55)
  );
  grp.add(core, innerRing, outerRing, warpRing);
  grp.position.set(portalX, -portalY, 10);

  let sparkAcc = 0;
  registerFx(grp, durationSec, (item, dt, elapsed, u) => {
    // Open fast (0..0.22), hold swirling (0.22..0.76), collapse shut (0.76..1.0)
    const openScale =
      u < 0.22
        ? Math.sin((u / 0.22) * Math.PI * 0.5)
        : u > 0.76
          ? Math.max(0.01, 1 - (u - 0.76) / 0.24)
          : 1.0 + Math.sin(elapsed * 12) * 0.05;
    item.obj.scale.set(openScale * 0.82, openScale * 1.16, 1);
    innerRing.rotation.z = elapsed * 5.2;
    outerRing.rotation.z = -elapsed * 3.6;
    warpRing.rotation.z = elapsed * 7.5;

    sparkAcc += dt;
    if (sparkAcc >= 0.06 && u < 0.8) {
      sparkAcc = 0;
      const ang = Math.random() * Math.PI * 2;
      const r = (48 + Math.random() * 24) * scale;
      spawnParticles(
        portalX + Math.cos(ang) * r,
        portalY + Math.sin(ang) * r,
        2,
        Math.random() < 0.6 ? 0xa855f7 : 0xe11d48
      );
    }
  });
}

/* ============================================================================
 * 8. CHARRED PITCH-BLACK ELIMINATION & RISING SMOKE / ASH VANISH FX
 * ========================================================================== */
const CHAR_DARK_COLOR = new THREE.Color(0x070709);
const CHAR_EMBER_COLOR = new THREE.Color(0xea580c);
const CHAR_BLACK_EMISSIVE = new THREE.Color(0x000000);

export function applyCharredBlackVisual(
  root: THREE.Object3D,
  charFactor: number,
  fadeOpacity: number,
  electricFlashHex: number | null = null
): void {
  const c = THREE.MathUtils.clamp(charFactor, 0, 1);
  const op = THREE.MathUtils.clamp(fadeOpacity, 0, 1);
  const emberStrength = c < 0.5 ? c * 1.4 : Math.max(0, (1 - (c - 0.5) * 1.55) * 0.7);

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      if ('color' in mat && (mat as THREE.MeshStandardMaterial).color instanceof THREE.Color) {
        const m = mat as THREE.MeshStandardMaterial;
        if (electricFlashHex !== null) {
          m.color.setHex(electricFlashHex);
        } else {
          m.color.lerp(CHAR_DARK_COLOR, Math.min(1, c * 0.85 + 0.15));
        }
      }
      if ('emissive' in mat && (mat as THREE.MeshStandardMaterial).emissive instanceof THREE.Color) {
        const m = mat as THREE.MeshStandardMaterial;
        if (electricFlashHex !== null) {
          m.emissive.setHex(electricFlashHex);
          m.emissiveIntensity = 1.6;
        } else {
          m.emissive.copy(CHAR_BLACK_EMISSIVE).lerp(CHAR_EMBER_COLOR, emberStrength);
          m.emissiveIntensity = emberStrength * 1.1;
        }
      }
      if (op < 0.99) {
        mat.transparent = true;
        mat.opacity = op;
      }
    }
  });
}

export function spawnCharredSmokeAndEmbers(
  x: number,
  y: number,
  scale: number,
  isSnapDust = false
): void {
  const puffCount = isSnapDust ? 5 : 3;
  for (let i = 0; i < puffCount; i++) {
    const isDust = isSnapDust && i % 2 === 0;
    const mat = new THREE.MeshBasicMaterial({
      color: isDust ? 0x18181b : 0x111116,
      transparent: true,
      opacity: isDust ? 0.88 : 0.72,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(
      isDust
        ? new THREE.OctahedronGeometry((4 + Math.random() * 5) * scale, 0)
        : new THREE.SphereGeometry((9 + Math.random() * 10) * scale, 10, 8),
      mat
    );
    const ox = x + (Math.random() - 0.5) * 44 * scale;
    const oy = y - (18 + Math.random() * 52) * scale;
    const driftX = (isSnapDust ? 55 + Math.random() * 65 : (Math.random() - 0.5) * 34) * scale;
    const riseY = (68 + Math.random() * 64) * scale;
    puff.position.set(ox, -oy, 22);

    registerFx(puff, 0.72 + Math.random() * 0.38, (item, _dt, _elapsed, u) => {
      item.obj.position.set(ox + driftX * u, -(oy - riseY * u), 22);
      const sc = isDust ? 1 - u * 0.85 : 0.65 + u * 1.55;
      item.obj.scale.setScalar(Math.max(0.05, sc));
      item.obj.rotation.z += 0.08;
      mat.opacity = (1 - u) * (isDust ? 0.88 : 0.7);
    });
  }

  // Hot orange embers or Thanos golden ash sparks
  spawnParticles(x, y - 36 * scale, isSnapDust ? 8 : 5, isSnapDust ? 0xfacc15 : 0xf97316);
  spawnParticles(x, y - 44 * scale, 4, 0x18181b);
}

/* ============================================================================
 * STEP & CLEANUP LIFECYCLE
 * ========================================================================== */
export function stepTerritoryWeaponVfx(
  dt: number,
  elapsed: number,
  ctx: TerritoryVfxStepCtx
): void {
  for (let i = activeFx.length - 1; i >= 0; i--) {
    const item = activeFx[i];
    item.age += dt;
    if (item.age >= item.maxAge) {
      scene.remove(item.obj);
      disposeObject3D(item.obj);
      activeFx.splice(i, 1);
      continue;
    }
    const u = Math.max(0, Math.min(1, item.age / item.maxAge));
    item.update(item, dt, elapsed, u, ctx);
  }
}

export function clearTerritoryWeaponVfx(): void {
  for (let i = activeFx.length - 1; i >= 0; i--) {
    const item = activeFx[i];
    scene.remove(item.obj);
    disposeObject3D(item.obj);
  }
  activeFx.length = 0;
}

export function hasActiveTerritoryWeaponVfx(): boolean {
  return activeFx.length > 0;
}
