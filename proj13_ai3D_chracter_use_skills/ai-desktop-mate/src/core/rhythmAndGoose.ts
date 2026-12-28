import * as THREE from 'three';
import { scene } from './scene';
import { appState, getDesktopFloorY } from './state';
import {
  spawnParticles,
  spawnShockwave,
  triggerRandomSpecial3DEffect,
} from './particles';
import {
  playAlertBeep,
  playDuckQuackSound,
  playHeadbuttBonkSound,
  playJumpSound,
  playLandSound,
  playStartledSquawkSound,
  playSuccessChimeSound,
  playWhooshSound,
} from './soundFx';
import {
  applyCharredBlackVisual,
  buildEnemyTacticalParachuteMesh,
  clearTerritoryWeaponVfx,
  hasActiveTerritoryWeaponVfx,
  spawnAirdropPlaneFx,
  spawnBlackHolePortalFx,
  spawnCapShieldBoomerangFx,
  spawnCharredSmokeAndEmbers,
  spawnCyberSwordSlashFx,
  spawnHeroChargeAuraFx,
  spawnIronManChargeFx,
  spawnIronManRepulsorBeamFx,
  spawnSpiderWebAttackFx,
  spawnThanosInfinityStrikeFx,
  spawnThanosOrbitingStonesFx,
  spawnThorLightningStrikeFx,
  spawnThorStormCloudFx,
  stepTerritoryWeaponVfx,
} from './territoryWeaponVfx3d';
import {
  createRealMicroDuckRivalVisuals,
  updateRealMicroDuckRivalVisuals,
  type RealMicroDuckRivalVisuals,
} from '../characters/microduck/microduckRealModel';
import {
  createDetachedOrionRivalVisuals,
  updateDetachedOrionRivalVisuals,
  type DetachedOrionRivalVisuals,
} from '../characters/orion/orionRealModel';
import {
  createDetachedJumperRivalVisuals,
  updateDetachedJumperRivalVisuals,
  type DetachedJumperRivalVisuals,
} from '../characters/jumper/jumperRealModel';
import {
  getRlRivalFrame,
  isMicroDuckRlReady,
  resetRlRivalAtPose,
  setRlRivalActive,
  setRlRivalCommand,
  setRlRivalPolicy,
  stepMicroDuckRl,
} from '../physics/microduckRlEngine';
import {
  initOrionIkEngine,
  isOrionIkReady,
  resetOrionIk,
  setOrionCommand,
  setOrionSkill,
  stepOrionIk,
} from '../physics/orionIkBridge';
import {
  initJumperRlEngine,
  isJumperRlReady,
  resetJumperRl,
  setJumperCommand,
  stepJumperRl,
  triggerJumperSkill,
} from '../physics/jumperRlBridge';
import {
  WEAPON_ACCESSORY_IDS,
  WEAPON_TO_CLIP_MAP,
  clearAccessorySlot3D,
  equipAccessory3D,
  getAccessoryCatalogItem,
  getSavedWeaponAccessorySetting,
  isCostumeAccessory,
  restoreSavedWeaponAccessory,
  triggerWeaponAction3D,
} from '../characters/accessories3d';
import type { AccessoryType } from './types';
import { createCloneMicroDuckMesh } from '../characters/characterRig';
import { isDesktopIconTaskActive } from '../physics/desktopIconInteract';
import { isWaterPoolActive, triggerStopSwimming } from './waterPool';
import { isP2pSessionActive } from './p2pArenaBridge';
import { isAnimationOverlayActive, playClip, stopAllClips } from './animationBinder';
import { hasActiveActionProps3D } from './props3d';
import { cancelWindowSwing, isWindowSwingActive } from '../physics/windowSwing';
import { isRlArena3dActive, stopRlArena3d } from './rlArenaBridge';
import { cancelFetchBall3D, isFetchBallActive } from './fetchBall3d';
import { cancelClackStandoff, isClackStandoffActive } from './clackCompanion3d';

interface FootprintItem {
  mesh: THREE.Group;
  life: number;
  maxLife: number;
}

const footprints: FootprintItem[] = [];
let footprintSpawnTimer = 0;

let lastKeyPressTotal = -1;
let typingKps = 0;
let continuousTypingTimer = 0;
let continuousMusicTimer = 0;
let typingReactionCooldown = 0;
let musicReactionCooldown = 0;
let manualBeatTimer = 0;
let rhythmSparkTimer = 0;
let smoothedAudioPeak = 0;
let smoothedAudioLeft = 0;
let smoothedAudioRight = 0;
let silenceHoldTimer = 1.0;
let studioBadgeTick = 0;

interface AudioEqStage {
  group: THREE.Group;
  bars: THREE.Mesh[];
  barMats: THREE.MeshBasicMaterial[];
  bassRing: THREE.Mesh;
  bassRingMat: THREE.MeshBasicMaterial;
}

let audioEqStage: AudioEqStage | null = null;
const EQ_BAR_COUNT = 16;
const EQ_PALETTE = [0x38bdf8, 0x818cf8, 0xc084fc, 0xf472b6, 0x34d399, 0x22d3ee];

function ensureAudioEqStage(): AudioEqStage {
  if (audioEqStage) return audioEqStage;
  const group = new THREE.Group();
  group.visible = false;

  const ringGeo = new THREE.RingGeometry(28, 33, 40);
  const bassRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });
  const bassRing = new THREE.Mesh(ringGeo, bassRingMat);
  bassRing.scale.set(1.35, 0.42, 1);
  group.add(bassRing);

  const bars: THREE.Mesh[] = [];
  const barMats: THREE.MeshBasicMaterial[] = [];
  const barGeo = new THREE.BoxGeometry(4.2, 1, 2.8);
  barGeo.translate(0, 0.5, 0);

  for (let i = 0; i < EQ_BAR_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: EQ_PALETTE[i % EQ_PALETTE.length],
      transparent: true,
      opacity: 0.86,
    });
    const bar = new THREE.Mesh(barGeo, mat);
    const angle = (i / EQ_BAR_COUNT) * Math.PI * 2;
    const rx = 44;
    const ry = 15;
    bar.position.set(Math.cos(angle) * rx, Math.sin(angle) * ry, Math.sin(angle) > 0 ? -4 : 5);
    bars.push(bar);
    barMats.push(mat);
    group.add(bar);
  }

  scene.add(group);
  audioEqStage = { group, bars, barMats, bassRing, bassRingMat };
  return audioEqStage;
}

function stepAudioEqualizer3D(delta: number, elapsed: number) {
  const rawPeak = appState.audioVisualizer3dEnabled ? appState.systemAudioPeak : 0;
  const rawL = appState.audioVisualizer3dEnabled ? appState.systemAudioLeft : 0;
  const rawR = appState.audioVisualizer3dEnabled ? appState.systemAudioRight : 0;
  const manualActive = manualBeatTimer > 0;

  const targetPeak = manualActive
    ? Math.max(rawPeak, 0.48 + Math.abs(Math.sin(elapsed * 8.4)) * 0.34)
    : rawPeak;
  const targetL = manualActive
    ? Math.max(rawL, 0.42 + Math.abs(Math.sin(elapsed * 7.8)) * 0.4)
    : rawL;
  const targetR = manualActive
    ? Math.max(rawR, 0.42 + Math.abs(Math.cos(elapsed * 8.6)) * 0.4)
    : rawR;

  const attack = Math.min(1, delta * 20);
  const release = Math.min(1, delta * 6.5);
  smoothedAudioPeak += (targetPeak - smoothedAudioPeak) * (targetPeak > smoothedAudioPeak ? attack : release);
  smoothedAudioLeft += (targetL - smoothedAudioLeft) * (targetL > smoothedAudioLeft ? attack : release);
  smoothedAudioRight += (targetR - smoothedAudioRight) * (targetR > smoothedAudioRight ? attack : release);

  if (manualActive && appState.audioBeatPulse <= 0.08 && Math.sin(elapsed * 12.5) > 0.92) {
    appState.audioBeatPulse = 0.88;
  }
  appState.audioBeatPulse = Math.max(0, appState.audioBeatPulse - delta * 3.4);

  if (smoothedAudioPeak > 0.024 || manualActive) {
    silenceHoldTimer = 0;
    appState.isSystemMusicPlaying = true;
  } else {
    silenceHoldTimer += delta;
    if (silenceHoldTimer > 0.55) {
      appState.isSystemMusicPlaying = false;
    }
  }

  if (appState.isStudioOpen) {
    studioBadgeTick += delta;
    if (studioBadgeTick >= 0.35) {
      studioBadgeTick = 0;
      const badge = document.getElementById('studio-audio-live-badge');
      if (badge) {
        if (!appState.audioVisualizer3dEnabled) {
          badge.textContent = '[AUDIO: TẮT]';
        } else if (appState.isSystemMusicPlaying) {
          const bpmTxt = appState.systemAudioBpm > 0 ? `${appState.systemAudioBpm} BPM` : 'LIVE';
          badge.textContent = `[AUDIO: ${bpmTxt} | ${Math.round(smoothedAudioPeak * 100)}%]`;
        } else {
          badge.textContent = '[AUDIO: NGHỈ]';
        }
      }
    }
  }

  if (!appState.isSystemMusicPlaying || appState.state === 'SLEEP' || appState.isEdgePeekMode) {
    if (audioEqStage) audioEqStage.group.visible = false;
    return;
  }

  const stage = ensureAudioEqStage();
  stage.group.visible = true;
  const s = appState.modelScale;
  stage.group.position.set(appState.posX, -appState.posY + 6 * s, -3);
  stage.group.scale.setScalar(s);

  const pulse = appState.audioBeatPulse;
  const ringScale = 1.32 + smoothedAudioPeak * 0.32 + pulse * 0.24;
  stage.bassRing.scale.set(ringScale, ringScale * 0.33, 1);
  stage.bassRingMat.opacity = Math.min(0.85, 0.22 + smoothedAudioPeak * 0.48 + pulse * 0.28);
  stage.bassRingMat.color.setHex(pulse > 0.45 ? 0xf472b6 : 0x38bdf8);

  const bpmHz = Math.max(1.4, (appState.systemAudioBpm || 120) / 60);
  for (let i = 0; i < EQ_BAR_COUNT; i++) {
    const angle = (i / EQ_BAR_COUNT) * Math.PI * 2;
    const isLeftSide = Math.cos(angle) < 0;
    const chAmp = isLeftSide ? smoothedAudioLeft : smoothedAudioRight;
    const wave =
      0.55 +
      0.45 * Math.abs(Math.sin(elapsed * bpmHz * Math.PI * 2 + i * 0.65)) +
      0.25 * Math.abs(Math.cos(elapsed * 13.5 - i * 0.9));
    const heightPx = Math.max(2.5, (5 + chAmp * 34 * wave + pulse * 11));
    const bar = stage.bars[i];
    bar.scale.y = heightPx;
    const mat = stage.barMats[i];
    mat.opacity = Math.min(0.95, 0.35 + chAmp * 0.6 + pulse * 0.2);
    if (pulse > 0.55 && i % 2 === 0) {
      mat.color.setHex(0xfde047);
    } else {
      mat.color.setHex(EQ_PALETTE[(i + Math.floor(elapsed * 3)) % EQ_PALETTE.length]);
    }
  }
}

let ambientRoamHatElapsed = 0;
let temporaryHatTimer = 0;

let gooseActiveTimer = 0;

type TerritoryEnemySpecies = 'microduck' | 'orion' | 'jumper';
type TerritoryEntryMode = 'walk_in' | 'airdrop_parachute' | 'black_hole_portal';

interface TerritoryDefenseState {
  combatMode: 'sword' | 'ufo_gun';
  enemySpecies: TerritoryEnemySpecies;
  enemyLabel: string;
  enemyUsingRealPhysics: boolean;
  entryMode: TerritoryEntryMode;
  entryDurationSec: number;
  weaponId: AccessoryType;
  previousWeaponId: AccessoryType;
  isRangedWeapon: boolean;
  combatClipStarted: boolean;
  combatDurationSec: number;
  actionMarks: number[];
  phase:
  | 'intruder_entering'
  | 'hero_charging'
  | 'combat_action'
  | 'enemy_eliminated'
  | 'winner_celebration';
  timer: number;
  startX: number;
  startY: number;
  intruderX: number;
  intruderY: number;
  intrudeTargetX: number;
  intrudeTargetY: number;
  floorY: number;
  fleeTargetX: number;
  actionsDone: number;
  hitBounceY: number;
  hitBounceVy: number;
  hitRecoilTilt: number;
  hitShakeTimer: number;
  elimSmokeTimer: number;
  elimSlammed: boolean;
  parachuteDetached: boolean;
}

interface LaserBoltItem {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  isFinisher: boolean;
  hitColor: number;
  ringColor: number;
  spinZ?: number;
}

let territoryCooldown = 120;
let lastEnemySpecies: TerritoryEnemySpecies | null = null;
let lastEntryMode: TerritoryEntryMode | null = null;
let territoryState: TerritoryDefenseState | null = null;
let heroSwordGroup: THREE.Group | null = null;
let heroGunGroup: THREE.Group | null = null;
let intruderDuckGroup: THREE.Group | null = null;
let enemyParachuteMesh: THREE.Group | null = null;
let enemyMicroDuckVisuals: RealMicroDuckRivalVisuals | null = null;
let enemyOrionVisuals: DetachedOrionRivalVisuals | null = null;
let enemyJumperVisuals: DetachedJumperRivalVisuals | null = null;
const laserBolts: LaserBoltItem[] = [];
let speakCb: ((msg: string) => void) | null = null;

export function registerRhythmGooseSpeakCallback(cb: (msg: string) => void) {
  speakCb = cb;
}

function speak(msg: string) {
  if (speakCb) {
    speakCb(msg);
  }
}

export function clearTemporaryAccessoryTimer() {
  temporaryHatTimer = 0;
  ambientRoamHatElapsed = 0;
}

function spawnDuckFootprint(x: number, y: number, walkDir: number) {
  const fp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });

  const heel = new THREE.Mesh(new THREE.CircleGeometry(4.5, 10), mat.clone());
  const toeCenter = new THREE.Mesh(new THREE.ConeGeometry(4.2, 9, 4), mat.clone());
  toeCenter.position.set(walkDir * 5, 0, 0);
  toeCenter.rotation.z = -walkDir * (Math.PI / 2);

  const toeL = new THREE.Mesh(new THREE.ConeGeometry(2.8, 7, 4), mat.clone());
  toeL.position.set(walkDir * 4.5, 3.5, 0);
  toeL.rotation.z = -walkDir * (Math.PI / 2) + 0.35;

  const toeR = new THREE.Mesh(new THREE.ConeGeometry(2.8, 7, 4), mat.clone());
  toeR.position.set(walkDir * 4.5, -3.5, 0);
  toeR.rotation.z = -walkDir * (Math.PI / 2) - 0.35;

  fp.add(heel, toeCenter, toeL, toeR);
  fp.position.set(x, -y + 2, -2);
  scene.add(fp);

  footprints.push({ mesh: fp, life: 0, maxLife: 3.2 });
}

export function triggerManualBeatDance() {
  if (isWaterPoolActive()) {
    triggerStopSwimming(false);
  }
  manualBeatTimer = 8.5;
  appState.rhythmIntensity = Math.max(appState.rhythmIntensity, 0.78);
  appState.setState('DANCING');
  appState.setExpression('happy', 4.5);
  appState.changeMood(6);
  spawnShockwave(appState.posX, appState.posY - 10, 0x38bdf8);
  spawnParticles(appState.posX, appState.posY - 85, 16, 0xf472b6);
  playJumpSound(appState.posX);
  speak('[BEAT DANCE] Bật chế độ nhún nhảy theo nhịp nhạc hệ thống & Visualizer 3D!');
}

export function triggerGooseMischiefMode(manual = true) {
  // Đã gỡ bỏ hiệu ứng vịt chạy theo bám và kéo con trỏ chuột theo yêu cầu người dùng.
  gooseActiveTimer = 0;
  if (manual) {
    speak('[INFO] Hiệu ứng vịt chạy theo bám chuột đã được tắt.');
  }
}

export function disposeThreeGroup(group: THREE.Group | null) {
  if (!group) return;
  if (group.parent) {
    group.parent.remove(group);
  }
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}

export function buildHeroSwordMesh(): THREE.Group {
  const s = appState.modelScale || 1.0;
  const sword = new THREE.Group();
  sword.position.set(24 * s, 72 * s, 14 * s);
  sword.scale.setScalar(s);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.85,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.75,
    metalness: 0.2,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.78,
    roughness: 0.15,
    metalness: 0.85,
  });

  const pommel = new THREE.Mesh(new THREE.SphereGeometry(3.2, 10, 10), goldMat);
  pommel.position.set(0, -11, 0);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 16, 10), gripMat);
  grip.position.set(0, -2, 0);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(16, 3.6, 5.5), goldMat);
  guard.position.set(0, 7, 0);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(3.4, 62, 1.4), bladeMat);
  blade.position.set(0, 39, 0);
  const bladeCore = new THREE.Mesh(new THREE.BoxGeometry(1.2, 58, 1.8), goldMat);
  bladeCore.position.set(0, 39, 0);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(2.4, 10, 4), bladeMat);
  tip.rotation.y = Math.PI / 4;
  tip.position.set(0, 75, 0);

  const slashArc = new THREE.Mesh(
    new THREE.TorusGeometry(42, 2.2, 8, 24, Math.PI * 0.75),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    })
  );
  slashArc.name = 'slashArc';
  slashArc.position.set(0, 24, 2);
  slashArc.visible = false;

  sword.add(pommel, grip, guard, blade, bladeCore, tip, slashArc);
  return sword;
}

export function buildHeroGunMesh(): THREE.Group {
  const s = appState.modelScale || 1.0;
  const gun = new THREE.Group();
  gun.position.set(24 * s, 74 * s, 16 * s);
  gun.scale.setScalar(s);

  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.65,
    metalness: 0.3,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.3,
    metalness: 0.78,
  });
  const plasmaMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.85,
    roughness: 0.15,
  });
  const muzzleMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

  const grip = new THREE.Mesh(new THREE.BoxGeometry(5, 14, 6), gripMat);
  grip.position.set(0, -6, -3);
  grip.rotation.x = 0.25;

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(8, 9, 26), bodyMat);
  receiver.position.set(0, 3, 6);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 22, 12), plasmaMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 4, 20);

  const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.9, 8, 16), muzzleMat);
  muzzleRing.position.set(0, 4, 31);

  gun.add(grip, receiver, barrel, muzzleRing);
  return gun;
}

function buildFallbackVillainOrionMesh(): THREE.Group {
  const g = new THREE.Group();
  const s = appState.modelScale || 1.0;
  g.scale.setScalar(s);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.45 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.35 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(58, 20, 26), bodyMat);
  body.position.set(0, 46, 0);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(44, 6, 28), redMat);
  stripe.position.set(0, 56, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(22, 16, 20), bodyMat);
  head.position.set(30, 56, 0);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(4, 6, 16), eyeMat);
  visor.position.set(41, 57, 0);
  g.add(body, stripe, head, visor);

  const legPositions: Array<[string, number, number]> = [
    ['legFL', 20, 11],
    ['legFR', 20, -11],
    ['legBL', -20, 11],
    ['legBR', -20, -11],
  ];
  for (const [name, lx, lz] of legPositions) {
    const leg = new THREE.Group();
    leg.name = name;
    leg.position.set(lx, 38, lz);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(8, 22, 7), redMat);
    upper.position.y = -11;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(6, 20, 6), bodyMat);
    lower.position.y = -28;
    leg.add(upper, lower);
    g.add(leg);
  }
  return g;
}

function buildFallbackVillainJumperMesh(): THREE.Group {
  const g = new THREE.Group();
  const s = appState.modelScale || 1.0;
  g.scale.setScalar(s);
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.34, metalness: 0.48 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.32, metalness: 0.35 });
  const visorMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(24, 18, 14), shellMat);
  dome.scale.set(1.25, 0.65, 1.05);
  dome.position.set(0, 34, 0);
  const crest = new THREE.Mesh(new THREE.BoxGeometry(36, 8, 22), crimsonMat);
  crest.position.set(0, 44, 0);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(22, 6, 5), visorMat);
  visor.position.set(0, 36, 23);
  g.add(dome, crest, visor);

  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1 : 1;
    const row = (i % 3) - 1;
    const leg = new THREE.Group();
    leg.name = `crabLeg${i}`;
    leg.position.set(side * 24, 30, row * 14);
    const seg1 = new THREE.Mesh(new THREE.BoxGeometry(22, 5, 5), crimsonMat);
    seg1.position.set(side * 10, -4, 0);
    seg1.rotation.z = side * -0.45;
    const seg2 = new THREE.Mesh(new THREE.BoxGeometry(5, 24, 5), shellMat);
    seg2.position.set(side * 20, -18, 0);
    leg.add(seg1, seg2);
    g.add(leg);
  }
  return g;
}

function buildEnemyVisualRoot(
  species: TerritoryEnemySpecies,
  withUfo: boolean
): { root: THREE.Group; usingRealPhysics: boolean } {
  const s = appState.modelScale || 1.0;
  const intruderRoot = new THREE.Group();
  let usingRealPhysics = false;

  if (species === 'microduck') {
    if (isMicroDuckRlReady()) {
      const rivalVis = createRealMicroDuckRivalVisuals(true);
      if (rivalVis) {
        enemyMicroDuckVisuals = rivalVis;
        rivalVis.root.scale.setScalar(s);
        setRlRivalActive(true);
        resetRlRivalAtPose(0, 0, 0);
        setRlRivalPolicy('velocity');
        setRlRivalCommand({ vx: 0.34, vy: 0, wz: 0 });
        const initFrame = getRlRivalFrame();
        if (initFrame) updateRealMicroDuckRivalVisuals(rivalVis, initFrame, true);
        intruderRoot.add(rivalVis.root);
        usingRealPhysics = true;
      }
    }
    if (!usingRealPhysics) {
      intruderRoot.add(createCloneMicroDuckMesh('#27272a', '#ef4444'));
    }
  } else if (species === 'orion') {
    if (isOrionIkReady() && appState.builtinModelType !== 'orion') {
      const orionVis = createDetachedOrionRivalVisuals(true);
      if (orionVis) {
        enemyOrionVisuals = orionVis;
        orionVis.root.scale.setScalar(s);
        resetOrionIk('stand');
        setOrionSkill('trot');
        setOrionCommand({ vx: 0.58, vy: 0, wz: 0 });
        const initFrame = stepOrionIk(0.016, false, 0);
        if (initFrame) updateDetachedOrionRivalVisuals(orionVis, initFrame);
        intruderRoot.add(orionVis.root);
        usingRealPhysics = true;
      }
    } else if (!isOrionIkReady()) {
      void initOrionIkEngine().catch(() => {});
    }
    if (!usingRealPhysics) {
      intruderRoot.add(buildFallbackVillainOrionMesh());
    }
  } else {
    // jumper crab 22-DoF
    if (isJumperRlReady() && appState.builtinModelType !== 'jumper') {
      const jumperVis = createDetachedJumperRivalVisuals(true);
      if (jumperVis) {
        enemyJumperVisuals = jumperVis;
        jumperVis.root.scale.setScalar(s);
        resetJumperRl();
        triggerJumperSkill('locomotion');
        setJumperCommand({ vx: 0.56, vy: 0, wz: 0 });
        const initFrame = stepJumperRl(0.016);
        if (initFrame) updateDetachedJumperRivalVisuals(jumperVis, initFrame);
        intruderRoot.add(jumperVis.root);
        usingRealPhysics = true;
      }
    } else if (!isJumperRlReady()) {
      void initJumperRlEngine().catch(() => {});
    }
    if (!usingRealPhysics) {
      intruderRoot.add(buildFallbackVillainJumperMesh());
    }
  }

  // Danger target chevron marker floating above the enemy's head
  const dangerMarker = new THREE.Mesh(
    new THREE.ConeGeometry(7 * s, 13 * s, 4),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  dangerMarker.name = 'enemyDangerMarker';
  dangerMarker.rotation.x = Math.PI;
  dangerMarker.position.set(0, (species === 'orion' ? 112 : species === 'jumper' ? 105 : 148) * s, 0);
  intruderRoot.add(dangerMarker);

  if (withUfo) {
    const ufoDisk = new THREE.Group();
    ufoDisk.name = 'ufoDisk';
    ufoDisk.scale.setScalar(s);
    const saucerMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.25, metalness: 0.85 });
    const neonRimMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0x8b5cf6,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const saucerDisc = new THREE.Mesh(new THREE.CylinderGeometry(36, 44, 7, 24), saucerMat);
    saucerDisc.position.y = -2;
    const neonRim = new THREE.Mesh(new THREE.TorusGeometry(40, 2.5, 10, 28), neonRimMat);
    neonRim.rotation.x = Math.PI / 2;
    neonRim.position.y = -2;
    const bottomDome = new THREE.Mesh(new THREE.SphereGeometry(14, 14, 10), domeMat);
    bottomDome.position.y = -8;
    ufoDisk.add(saucerDisc, neonRim, bottomDome);
    intruderRoot.add(ufoDisk);
  }

  return { root: intruderRoot, usingRealPhysics };
}

export function showWinnerVictoryBanner(x: number, y: number) {
  const existing = document.getElementById('territory-winner-banner');
  if (existing) existing.remove();

  const root = document.getElementById('app-ui') || document.body;
  const s = appState.modelScale || 1.0;
  const el = document.createElement('div');
  el.id = 'territory-winner-banner';
  el.style.cssText = [
    'position: fixed',
    `left: ${Math.max(16, Math.min((appState.W || window.innerWidth) - 130, Math.round(x - 52)))}px`,
    `top: ${Math.max(18, Math.min((appState.H || window.innerHeight) - 70, Math.round(y - 210 * s)))}px`,
    'padding: 6px 16px',
    'border-radius: 999px',
    'background: linear-gradient(135deg, rgba(15, 23, 42, 0.94), rgba(120, 53, 15, 0.92))',
    'border: 1.5px solid rgba(250, 204, 21, 0.9)',
    'box-shadow: 0 8px 22px rgba(245, 158, 11, 0.4)',
    'color: #fef08a',
    'font-size: 13px',
    'font-weight: 900',
    'letter-spacing: 1.2px',
    'z-index: 9998',
    'pointer-events: none',
    'transition: opacity 0.45s ease, transform 0.45s ease',
  ].join(';');
  el.textContent = 'WINNER';

  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-10px)';
  }, 1450);
  setTimeout(() => {
    el.remove();
  }, 2000);
}

function clearAllLaserBolts() {
  for (let i = laserBolts.length - 1; i >= 0; i--) {
    const b = laserBolts[i];
    scene.remove(b.mesh);
    b.mesh.geometry.dispose();
    (b.mesh.material as THREE.Material).dispose();
    laserBolts.splice(i, 1);
  }
}

let lastTerritoryWeapon: AccessoryType | null = null;

function disposeTerritoryDefense() {
  const prevState = territoryState;
  if (enemyMicroDuckVisuals) {
    setRlRivalActive(false);
    enemyMicroDuckVisuals = null;
  }
  enemyOrionVisuals = null;
  enemyJumperVisuals = null;
  if (enemyParachuteMesh && intruderDuckGroup) {
    intruderDuckGroup.remove(enemyParachuteMesh);
  }
  disposeThreeGroup(enemyParachuteMesh);
  enemyParachuteMesh = null;
  disposeThreeGroup(heroSwordGroup);
  heroSwordGroup = null;
  disposeThreeGroup(heroGunGroup);
  heroGunGroup = null;
  disposeThreeGroup(intruderDuckGroup);
  intruderDuckGroup = null;
  clearAllLaserBolts();
  clearTerritoryWeaponVfx();
  territoryState = null;

  // Khôi phục đúng cài đặt vũ khí trong Tủ Phụ Kiện của người dùng (biến mất nếu không đeo vũ khí)
  if (prevState) {
    restoreSavedWeaponAccessory(false);
  }
}

function getWeaponCombatChoreography(weaponId: AccessoryType, isUfo: boolean): {
  isRanged: boolean;
  stopDist: number;
  durationSec: number;
  actionMarks: number[];
} {
  switch (weaponId) {
    case 'weapon_ironman_gauntlet':
      return { isRanged: true, stopDist: isUfo ? 245 : 195, durationSec: 2.3, actionMarks: [0.42, 0.98, 1.52] };
    case 'weapon_web_shooter':
      return { isRanged: true, stopDist: isUfo ? 235 : 185, durationSec: 2.2, actionMarks: [0.38, 0.92, 1.46] };
    case 'weapon_mjolnir':
      return { isRanged: true, stopDist: isUfo ? 240 : 175, durationSec: 2.5, actionMarks: [0.54, 1.16, 1.78] };
    case 'weapon_cap_shield':
      return { isRanged: true, stopDist: isUfo ? 230 : 155, durationSec: 2.25, actionMarks: [0.36, 0.94, 1.52] };
    case 'weapon_thanos_gauntlet':
      return { isRanged: true, stopDist: isUfo ? 250 : 205, durationSec: 2.6, actionMarks: [0.62, 1.28, 1.92] };
    default:
      // weapon_sword: cận chiến lao chém liên hoàn 3 nhát (nếu là UFO thì phóng sóng kiếm năng lượng tầm xa!)
      return {
        isRanged: isUfo,
        stopDist: isUfo ? 225 : 82,
        durationSec: 2.15,
        actionMarks: [0.32, 0.86, 1.42],
      };
  }
}

function getWeaponVisualTheme(weaponId: AccessoryType): {
  boltColor: number;
  finisherColor: number;
  ringColor: number;
  verb: string;
} {
  switch (weaponId) {
    case 'weapon_ironman_gauntlet':
      return { boltColor: 0x38bdf8, finisherColor: 0xfacc15, ringColor: 0x38bdf8, verb: 'bắn xung Repulsor' };
    case 'weapon_web_shooter':
      return { boltColor: 0xf8fafc, finisherColor: 0xe2e8f0, ringColor: 0xf8fafc, verb: 'phóng tơ nhện trói' };
    case 'weapon_mjolnir':
      return { boltColor: 0x60a5fa, finisherColor: 0xe0f2fe, ringColor: 0x38bdf8, verb: 'triệu hồi sấm sét Mjolnir' };
    case 'weapon_cap_shield':
      return { boltColor: 0xef4444, finisherColor: 0x3b82f6, ringColor: 0xef4444, verb: 'ném xoáy Khiên Vibranium' };
    case 'weapon_thanos_gauntlet':
      return { boltColor: 0xc084fc, finisherColor: 0xfef08a, ringColor: 0xc084fc, verb: 'búng tay 6 Đá Vô Cực' };
    default:
      return { boltColor: 0x22d3ee, finisherColor: 0xfacc15, ringColor: 0x22d3ee, verb: 'chém xoay Kiếm Năng Lượng' };
  }
}

function isAnotherEffectBusyForTerritory(): boolean {
  return (
    isDesktopIconTaskActive() ||
    isWaterPoolActive() ||
    isWindowSwingActive() ||
    isRlArena3dActive() ||
    isFetchBallActive() ||
    isClackStandoffActive() ||
    isAnimationOverlayActive() ||
    hasActiveActionProps3D() ||
    isP2pSessionActive() ||
    appState.activeWindowTask !== null ||
    appState.foodTarget !== null ||
    appState.isMapInfiltrationActive ||
    appState.isEdgePeekMode ||
    appState.isMigratedOut ||
    appState.quietCompanionMode ||
    appState.state !== 'IDLE'
  );
}

export function triggerTerritoryDefenseMode(manual = true, forcedType?: 'sword' | 'ufo') {
  if (isDesktopIconTaskActive() || appState.state === 'DRAGGING') return;
  if (!manual && (territoryState !== null || isAnotherEffectBusyForTerritory())) {
    return;
  }
  if (manual) {
    stopAllClips();
    if (isWindowSwingActive()) {
      cancelWindowSwing();
    }
    if (isRlArena3dActive()) {
      stopRlArena3d(false);
    }
    if (isFetchBallActive()) {
      cancelFetchBall3D();
    }
    if (isClackStandoffActive()) {
      cancelClackStandoff();
    }
  }
  if (isWaterPoolActive()) {
    triggerStopSwimming(false);
  }
  appState.activeWindowTask = null;
  appState.attachedWindowHwnd = null;
  disposeTerritoryDefense();

  territoryCooldown = 190.0;

  const isUfo = forcedType === 'ufo';

  const w = appState.W || window.innerWidth || 1920;
  const s = appState.modelScale || 1.0;
  const floorY = getDesktopFloorY(appState.H || window.innerHeight || 1080);
  const skyHoverY = Math.max(140, floorY - 185 * s);
  const fromRight = Math.random() < 0.5;

  let targetX = fromRight
    ? Math.max(180, Math.min(w - 160, w * 0.72))
    : Math.max(160, Math.min(w - 180, w * 0.28));
  const targetY = isUfo ? skyHoverY : floorY;
  const fleeX = fromRight ? w + 100 : -100;

  const minSep = isUfo ? 220 : 185;
  if (Math.abs(targetX - appState.posX) < minSep) {
    targetX =
      appState.posX > w * 0.5
        ? Math.max(160, appState.posX - (isUfo ? 260 : 255))
        : Math.min(w - 160, appState.posX + (isUfo ? 260 : 255));
  }

  // Random 1 trong 3 loài kẻ thù (MicroDuck ONNX / Orion Dog IK / Jumper Crab ONNX)
  const speciesPool: TerritoryEnemySpecies[] = (['microduck', 'orion', 'jumper'] as TerritoryEnemySpecies[]).filter(
    (sp) => sp !== lastEnemySpecies
  );
  const chosenSpecies = speciesPool[Math.floor(Math.random() * speciesPool.length)] || 'microduck';
  lastEnemySpecies = chosenSpecies;
  const enemyLabel =
    chosenSpecies === 'orion'
      ? 'Chó Robot Orion Hắc Ám'
      : chosenSpecies === 'jumper'
        ? 'Cua Robot Jumper Hắc Ám'
        : 'Vịt MicroDuck Hắc Ám';

  // Random 1 trong 3 kiểu đổ bộ: đi bộ vào / nhảy dù từ máy bay / xuất hiện từ lỗ đen
  const entryPool: TerritoryEntryMode[] = isUfo
    ? ['walk_in']
    : (['walk_in', 'airdrop_parachute', 'black_hole_portal'] as TerritoryEntryMode[]).filter(
        (m) => m !== lastEntryMode
      );
  const chosenEntry = entryPool[Math.floor(Math.random() * entryPool.length)] || 'walk_in';
  if (!isUfo) lastEntryMode = chosenEntry;

  const startX =
    chosenEntry === 'walk_in' ? (fromRight ? w + 65 : -65) : targetX;
  const startY =
    chosenEntry === 'airdrop_parachute'
      ? Math.max(90, floorY - 410 * s)
      : chosenEntry === 'black_hole_portal'
        ? floorY - 58 * s
        : targetY;
  const entryDurationSec =
    chosenEntry === 'airdrop_parachute' ? 2.15 : chosenEntry === 'black_hole_portal' ? 1.55 : 1.5;

  // Random 1 trong 6 vũ khí 3D thật (đeo TẠM THỜI persist=false để không ghi đè cài đặt phụ kiện của người dùng!)
  const previousWeaponId = getSavedWeaponAccessorySetting();
  const weaponPool = WEAPON_ACCESSORY_IDS.filter((id) => id !== lastTerritoryWeapon);
  const chosenWeapon =
    weaponPool[Math.floor(Math.random() * weaponPool.length)] || WEAPON_ACCESSORY_IDS[0];
  lastTerritoryWeapon = chosenWeapon;
  equipAccessory3D(chosenWeapon, false, false);
  const weaponMeta = getAccessoryCatalogItem(chosenWeapon);
  const weaponTheme = getWeaponVisualTheme(chosenWeapon);
  const combatChoreo = getWeaponCombatChoreography(chosenWeapon, isUfo);

  const builtEnemy = buildEnemyVisualRoot(chosenSpecies, isUfo);
  intruderDuckGroup = builtEnemy.root;
  intruderDuckGroup.position.set(startX, -startY, 12);
  if (chosenEntry === 'black_hole_portal') {
    intruderDuckGroup.scale.setScalar(0.05);
  }
  if (chosenEntry === 'airdrop_parachute') {
    enemyParachuteMesh = buildEnemyTacticalParachuteMesh(s);
    intruderDuckGroup.add(enemyParachuteMesh);
    spawnAirdropPlaneFx(fromRight, Math.max(76, startY - 26 * s), w, 2.25, s);
  } else if (chosenEntry === 'black_hole_portal') {
    spawnBlackHolePortalFx(targetX, floorY - 78 * s, 1.75, s);
  }
  scene.add(intruderDuckGroup);

  territoryState = {
    combatMode: isUfo ? 'ufo_gun' : 'sword',
    enemySpecies: chosenSpecies,
    enemyLabel,
    enemyUsingRealPhysics: builtEnemy.usingRealPhysics,
    entryMode: chosenEntry,
    entryDurationSec,
    weaponId: chosenWeapon,
    previousWeaponId,
    isRangedWeapon: combatChoreo.isRanged,
    combatClipStarted: false,
    combatDurationSec: combatChoreo.durationSec,
    actionMarks: combatChoreo.actionMarks,
    phase: 'intruder_entering',
    timer: 0,
    startX,
    startY,
    intruderX: startX,
    intruderY: startY,
    intrudeTargetX: targetX,
    intrudeTargetY: targetY,
    floorY,
    fleeTargetX: fleeX,
    actionsDone: 0,
    hitBounceY: 0,
    hitBounceVy: 0,
    hitRecoilTilt: 0,
    hitShakeTimer: 0,
    elimSmokeTimer: 0,
    elimSlammed: false,
    parachuteDetached: false,
  };

  appState.velX = 0;
  appState.velY = 0;
  appState.walkDir = targetX >= appState.posX ? 1 : -1;
  appState.setState('ALERT');
  appState.setExpression('surprised', 2.2);
  playDuckQuackSound(appState.posX);
  spawnShockwave(appState.posX, appState.posY - 40, weaponTheme.ringColor);
  const entryText = isUfo
    ? `cưỡi UFO xâm nhập`
    : chosenEntry === 'airdrop_parachute'
      ? `nhảy dù từ máy bay đổ bộ`
      : chosenEntry === 'black_hole_portal'
        ? `xé toạc Lỗ Đen bước ra`
        : `đang đi bộ xâm phạm`;
  speak(
    `[BÁO ĐỘNG LÃNH THỔ!] ${enemyLabel} vừa ${entryText}! Rút ngẫu nhiên ${weaponMeta.shortLabel} ra ${weaponTheme.verb} tiêu diệt ngay!`
  );
}

function stepTerritoryDefense(delta: number, elapsed: number): boolean {
  if (!territoryState) return false;
  if (appState.state === 'DRAGGING') {
    disposeTerritoryDefense();
    return false;
  }

  const st = territoryState;
  const s = appState.modelScale || 1.0;
  const isUfo = st.combatMode === 'ufo_gun';
  st.timer += delta;

  // Cập nhật các tia/đòn vũ khí bay vào kẻ địch
  for (let i = laserBolts.length - 1; i >= 0; i--) {
    const b = laserBolts[i];
    b.x += b.vx * delta;
    b.y += b.vy * delta;
    b.mesh.position.set(b.x, -b.y, 18);
    if (b.spinZ) {
      b.mesh.rotation.z += b.spinZ * delta;
      b.mesh.rotation.x += b.spinZ * 0.4 * delta;
    }

    const hitTargetY = isUfo ? st.intruderY - 20 * s : st.intruderY - 58 * s;
    const distToTarget = Math.hypot(b.x - st.intruderX, b.y - hitTargetY);
    if (distToTarget <= 40 * s || b.x < -120 || b.x > (appState.W || 1920) + 120 || b.y < -120) {
      const impactDir = st.intruderX >= appState.posX ? 1 : -1;
      if (st.weaponId === 'weapon_thanos_gauntlet') {
        [0xc084fc, 0x38bdf8, 0xf87171, 0xfb923c, 0x4ade80, 0xfef08a].forEach((c) =>
          spawnParticles(b.x, b.y, b.isFinisher ? 4 : 2, c)
        );
      } else {
        spawnParticles(b.x, b.y, b.isFinisher ? 18 : 11, b.hitColor);
      }
      spawnShockwave(st.intruderX, hitTargetY, b.ringColor);
      st.intruderX += impactDir * (b.isFinisher ? 56 : 30);
      scene.remove(b.mesh);
      b.mesh.geometry.dispose();
      (b.mesh.material as THREE.Material).dispose();
      laserBolts.splice(i, 1);
    }
  }

  const applyIntruderImpact = (knockDir: number, heavy: boolean, liftUp = 0) => {
    st.intruderX += knockDir * (heavy ? 76 : 36);
    st.hitRecoilTilt = -knockDir * (heavy ? 0.68 : 0.36);
    st.hitShakeTimer = heavy ? 0.38 : 0.2;
    if (liftUp > 0) {
      st.hitBounceVy = Math.max(st.hitBounceVy, liftUp * 7.2);
    }
    playHeadbuttBonkSound(st.intruderX, heavy);
    if (heavy) {
      playLandSound(st.intruderX);
      playStartledSquawkSound(st.intruderX);
    }
  };

  stepTerritoryWeaponVfx(delta, elapsed, {
    heroX: appState.posX,
    heroY: appState.posY,
    intruderX: st.intruderX,
    intruderY: st.intruderY,
    scale: s,
    onImpact: applyIntruderImpact,
  });

  // Cập nhật vật lý giật lùi / bật văng trên không của kẻ địch khi trúng đòn Avengers
  if (st.hitBounceY > 0 || st.hitBounceVy > 0) {
    st.hitBounceY += st.hitBounceVy * delta;
    st.hitBounceVy -= 1150 * delta;
    if (st.hitBounceY <= 0) {
      st.hitBounceY = 0;
      st.hitBounceVy = 0;
    }
  }
  st.hitRecoilTilt = THREE.MathUtils.lerp(st.hitRecoilTilt, 0, Math.min(1, delta * 9.5));
  if (st.hitShakeTimer > 0) {
    st.hitShakeTimer = Math.max(0, st.hitShakeTimer - delta);
  }

  // Cập nhật di chuyển ONNX/IK thật cho kẻ thù (MicroDuck / Orion / Jumper)
  if (st.enemyUsingRealPhysics && st.phase !== 'winner_celebration') {
    const enemyWalking = st.phase === 'intruder_entering' && st.entryMode === 'walk_in';
    if (enemyMicroDuckVisuals) {
      if (appState.builtinModelType !== 'microduck') {
        stepMicroDuckRl(delta, false);
      }
      setRlRivalPolicy(enemyWalking ? 'velocity' : 'stand');
      setRlRivalCommand({ vx: enemyWalking ? 0.34 : 0, vy: 0, wz: 0 });
      const rf = getRlRivalFrame();
      if (rf) updateRealMicroDuckRivalVisuals(enemyMicroDuckVisuals, rf, true);
    } else if (enemyOrionVisuals && appState.builtinModelType !== 'orion') {
      setOrionSkill(enemyWalking ? 'trot' : 'stand');
      setOrionCommand({ vx: enemyWalking ? 0.58 : 0, vy: 0, wz: 0 });
      const of = stepOrionIk(delta, false, 0);
      if (of) updateDetachedOrionRivalVisuals(enemyOrionVisuals, of);
    } else if (enemyJumperVisuals && appState.builtinModelType !== 'jumper') {
      if (enemyWalking) {
        triggerJumperSkill('locomotion');
        setJumperCommand({ vx: 0.56, vy: 0, wz: 0 });
      } else {
        setJumperCommand({ vx: 0, vy: 0, wz: 0 });
      }
      const jf = stepJumperRl(delta);
      if (jf) updateDetachedJumperRivalVisuals(enemyJumperVisuals, jf);
    }
  }

  if (intruderDuckGroup) {
    const hoverBob = isUfo ? Math.sin(elapsed * 5.2) * 8 * s : 0;
    const shakeX = st.hitShakeTimer > 0 ? Math.sin(elapsed * 95) * 9 * s * (st.hitShakeTimer / 0.35) : 0;
    intruderDuckGroup.position.set(
      st.intruderX + shakeX,
      -(st.intruderY + hoverBob - st.hitBounceY * s),
      12
    );
    if (st.phase !== 'enemy_eliminated') {
      intruderDuckGroup.rotation.z = st.hitRecoilTilt;
    }

    // Fallback gait animation when using procedural enemy mesh
    if (!st.enemyUsingRealPhysics) {
      const walkingNow = st.phase === 'intruder_entering' && st.entryMode === 'walk_in';
      const stride = walkingNow ? Math.sin(elapsed * 16) * 0.58 : 0;
      const legL = intruderDuckGroup.getObjectByName('legL');
      const legR = intruderDuckGroup.getObjectByName('legR');
      if (legL) legL.rotation.x = stride;
      if (legR) legR.rotation.x = -stride;

      const legFL = intruderDuckGroup.getObjectByName('legFL');
      const legFR = intruderDuckGroup.getObjectByName('legFR');
      const legBL = intruderDuckGroup.getObjectByName('legBL');
      const legBR = intruderDuckGroup.getObjectByName('legBR');
      if (legFL) legFL.rotation.z = stride;
      if (legBR) legBR.rotation.z = stride;
      if (legFR) legFR.rotation.z = -stride;
      if (legBL) legBL.rotation.z = -stride;

      for (let ci = 0; ci < 6; ci++) {
        const cLeg = intruderDuckGroup.getObjectByName(`crabLeg${ci}`);
        if (cLeg) cLeg.rotation.y = (ci % 2 === 0 ? 1 : -1) * stride * 0.6;
      }
    }

    const marker = intruderDuckGroup.getObjectByName('enemyDangerMarker');
    if (marker) {
      marker.visible = st.phase !== 'enemy_eliminated';
      marker.rotation.y += delta * 4.5;
    }
    if (enemyParachuteMesh && !st.parachuteDetached) {
      enemyParachuteMesh.rotation.z = Math.sin(elapsed * 4.5) * 0.16;
    }
    if (isUfo) {
      const ufoDisk = intruderDuckGroup.getObjectByName('ufoDisk');
      if (ufoDisk) ufoDisk.rotation.y += delta * 5.5;
    }
  }

  if (st.phase === 'intruder_entering') {
    const p = Math.min(1, st.timer / st.entryDurationSec);
    if (st.entryMode === 'airdrop_parachute') {
      // Nhảy dù lượn từ máy bay xuống đất
      const easeOut = 1 - Math.pow(1 - p, 1.45);
      st.intruderX = st.intrudeTargetX + Math.sin(p * Math.PI * 2.5) * 28 * s * (1 - p);
      st.intruderY = THREE.MathUtils.lerp(st.startY, st.intrudeTargetY, easeOut);
      if (intruderDuckGroup) {
        intruderDuckGroup.rotation.y = appState.posX >= st.intruderX ? 0.72 : -0.72;
      }
      if (p >= 0.96 && enemyParachuteMesh && !st.parachuteDetached) {
        st.parachuteDetached = true;
        intruderDuckGroup?.remove(enemyParachuteMesh);
        disposeThreeGroup(enemyParachuteMesh);
        enemyParachuteMesh = null;
        playLandSound(st.intruderX);
        spawnShockwave(st.intruderX, st.floorY, 0xef4444);
        spawnParticles(st.intruderX, st.floorY - 10, 12, 0x94a3b8);
      }
    } else if (st.entryMode === 'black_hole_portal') {
      // Phóng ra từ hố đen không-thời gian 3D rồi đáp sàn
      const emergeP = Math.min(1, p / 0.72);
      const jumpArc = Math.sin(emergeP * Math.PI) * 58 * s;
      st.intruderX = st.intrudeTargetX;
      st.intruderY = THREE.MathUtils.lerp(st.startY, st.intrudeTargetY, emergeP) - jumpArc;
      if (intruderDuckGroup) {
        intruderDuckGroup.scale.setScalar(0.08 + 0.92 * Math.min(1, emergeP * 1.35));
        intruderDuckGroup.rotation.y = appState.posX >= st.intruderX ? 0.72 : -0.72;
      }
      if (emergeP >= 0.98 && st.actionsDone === 0) {
        st.actionsDone = 1;
        playLandSound(st.intruderX);
        spawnShockwave(st.intruderX, st.floorY, 0xa855f7);
      }
    } else {
      // Đi bộ vào từ mép màn hình bằng bước chân ONNX/IK thật
      st.intruderX = st.startX + (st.intrudeTargetX - st.startX) * p;
      st.intruderY = st.startY + (st.intrudeTargetY - st.startY) * p;
      if (intruderDuckGroup) {
        const moveRight = st.intrudeTargetX >= st.startX;
        intruderDuckGroup.rotation.y = st.enemySpecies === 'orion' ? (moveRight ? 0 : Math.PI) : moveRight ? 1.15 : -1.15;
      }
    }

    appState.posY += (st.floorY - appState.posY) * Math.min(1, delta * 8);
    appState.walkDir = st.intruderX >= appState.posX ? 1 : -1;
    appState.setState('ALERT');

    if (st.timer >= st.entryDurationSec) {
      if (enemyParachuteMesh && !st.parachuteDetached) {
        st.parachuteDetached = true;
        intruderDuckGroup?.remove(enemyParachuteMesh);
        disposeThreeGroup(enemyParachuteMesh);
        enemyParachuteMesh = null;
      }
      if (intruderDuckGroup) {
        intruderDuckGroup.scale.setScalar(1);
      }
      st.intruderY = st.intrudeTargetY;
      st.phase = 'hero_charging';
      st.timer = 0;
      st.actionsDone = 0;
      playWhooshSound(appState.posX);
    }
    return true;
  }

  if (st.phase === 'hero_charging') {
    const dx = st.intruderX - appState.posX;
    const dist = Math.abs(dx);
    const stopDist = getWeaponCombatChoreography(st.weaponId, isUfo).stopDist;
    appState.walkDir = dx >= 0 ? 1 : -1;
    appState.setState('WALKING');
    if (dist > stopDist) {
      appState.posX += Math.sign(dx) * Math.min(dist - stopDist, 460 * delta);
    }
    appState.posY += (st.floorY - appState.posY) * Math.min(1, delta * 10);
    if (intruderDuckGroup) {
      intruderDuckGroup.rotation.y = appState.posX >= st.intruderX ? 0.55 : -0.55;
    }
    if (dist <= stopDist + 6 || st.timer >= 2.0) {
      st.phase = 'combat_action';
      st.timer = 0;
      st.actionsDone = 0;
      st.combatClipStarted = false;
    }
    return true;
  }

  if (st.phase === 'combat_action') {
    const dir = st.intruderX >= appState.posX ? 1 : -1;
    appState.walkDir = dir;

    const wTheme = getWeaponVisualTheme(st.weaponId);
    const wMeta = getAccessoryCatalogItem(st.weaponId);

    // Chạy đúng hoạt ảnh chiến đấu toàn thân 3D + khởi động vòng hào quang/tụ lực chuẩn Avengers!
    if (!st.combatClipStarted) {
      st.combatClipStarted = true;
      appState.setState('IDLE');
      const clipId = WEAPON_TO_CLIP_MAP[st.weaponId];
      if (clipId) {
        playClip(clipId, { durationSec: st.combatDurationSec, useClipAudio: true });
      }
      spawnHeroChargeAuraFx(wTheme.boltColor, wTheme.finisherColor, st.combatDurationSec + 0.15, s);
      playAlertBeep(appState.posX);

      if (st.weaponId === 'weapon_ironman_gauntlet') {
        spawnIronManChargeFx(dir, st.actionMarks[0] + 0.08, s);
      } else if (st.weaponId === 'weapon_mjolnir') {
        spawnThorStormCloudFx(st.combatDurationSec + 0.35, s);
      } else if (st.weaponId === 'weapon_thanos_gauntlet') {
        spawnThanosOrbitingStonesFx(st.combatDurationSec + 0.1, s);
      }
    }

    // Quay mặt về phía kẻ địch trong lúc thi triển hoạt ảnh vũ khí
    appState.facingAngle = THREE.MathUtils.lerp(
      appState.facingAngle,
      dir * 0.55,
      Math.min(1, delta * 12)
    );

    const actionMarks = st.actionMarks;
    const muzzleX = appState.posX + dir * 30 * s;
    const muzzleY = appState.posY - 82 * s;
    const aimY = isUfo ? st.intruderY - 22 * s : st.intruderY - 62 * s;

    if (!st.isRangedWeapon) {
      // Cận chiến (Kiếm Năng Lượng): lao chém neon trăng khuyết + Omega X-Slash kết liễu!
      if (st.actionsDone < actionMarks.length && st.timer >= actionMarks[st.actionsDone]) {
        const strikeIdx = st.actionsDone;
        st.actionsDone++;
        const isFinisher = st.actionsDone === actionMarks.length;
        triggerWeaponAction3D(false);
        playWhooshSound(appState.posX);
        spawnCyberSwordSlashFx(muzzleX, muzzleY, st.intruderX, aimY, strikeIdx, isFinisher, false, s);
        applyIntruderImpact(dir, isFinisher, isFinisher ? 52 : 20);
        appState.squashX = isFinisher ? 1.24 : 1.18;
        appState.squashY = isFinisher ? 0.80 : 0.86;
      }

      const finStart = actionMarks[actionMarks.length - 1] - 0.14;
      if (st.timer >= finStart && st.timer <= finStart + 0.56) {
        const jumpP = Math.min(1, (st.timer - finStart) / 0.56);
        appState.posY = st.floorY - Math.sin(jumpP * Math.PI) * 58;
      } else {
        appState.posY = st.floorY;
      }
    } else {
      // Hiệu ứng bay/lơ lửng điện ảnh cho Iron Man, Thor Mjolnir & Thanos
      if (
        st.weaponId === 'weapon_ironman_gauntlet' ||
        st.weaponId === 'weapon_mjolnir' ||
        st.weaponId === 'weapon_thanos_gauntlet'
      ) {
        const hoverEnv = Math.sin(Math.min(1, st.timer / st.combatDurationSec) * Math.PI);
        const liftPx = st.weaponId === 'weapon_mjolnir' ? 38 : st.weaponId === 'weapon_thanos_gauntlet' ? 28 : 22;
        appState.posY = st.floorY - hoverEnv * liftPx * s;
      } else {
        appState.posY = st.floorY;
      }

      if (st.actionsDone < actionMarks.length && st.timer >= actionMarks[st.actionsDone]) {
        const strikeIdx = st.actionsDone;
        st.actionsDone++;
        const isFinisher = st.actionsDone === actionMarks.length;
        triggerWeaponAction3D(false);
        playWhooshSound(appState.posX);

        if (st.weaponId === 'weapon_ironman_gauntlet') {
          spawnIronManRepulsorBeamFx(muzzleX, muzzleY, st.intruderX, aimY, isFinisher, s);
          applyIntruderImpact(dir, isFinisher, isFinisher ? 44 : 16);
        } else if (st.weaponId === 'weapon_mjolnir') {
          spawnThorLightningStrikeFx(appState.posX, appState.posY, st.intruderX, aimY, isFinisher, s);
          applyIntruderImpact(dir, isFinisher, isFinisher ? 60 : 28);
        } else if (st.weaponId === 'weapon_cap_shield') {
          spawnCapShieldBoomerangFx(muzzleX, muzzleY, st.intruderX, aimY, isFinisher, s, applyIntruderImpact);
        } else if (st.weaponId === 'weapon_web_shooter') {
          spawnSpiderWebAttackFx(muzzleX, muzzleY, st.intruderX, aimY, isFinisher, s);
          applyIntruderImpact(dir, isFinisher, isFinisher ? 56 : 18);
        } else if (st.weaponId === 'weapon_thanos_gauntlet') {
          spawnThanosInfinityStrikeFx(muzzleX, muzzleY, st.intruderX, aimY, isFinisher, s);
          applyIntruderImpact(dir, isFinisher, isFinisher ? 64 : 24);
        } else {
          // Kiếm Năng Lượng đấu UFO: phóng sóng chém trăng khuyết + Omega X-Slash lên trời!
          spawnCyberSwordSlashFx(muzzleX, muzzleY, st.intruderX, aimY, strikeIdx, isFinisher, true, s);
          applyIntruderImpact(dir, isFinisher, isFinisher ? 48 : 22);
        }

        appState.squashX = isFinisher ? 0.84 : 0.9;
        appState.squashY = isFinisher ? 1.2 : 1.12;
      }
    }

    if (st.timer >= st.combatDurationSec) {
      appState.posY = st.floorY;
      st.phase = 'enemy_eliminated';
      st.timer = 0;
      st.elimSmokeTimer = 0;
      st.elimSlammed = false;
      playStartledSquawkSound(st.intruderX);
      playLandSound(st.intruderX);
      const elimLineMap: Partial<Record<AccessoryType, string>> = {
        weapon_ironman_gauntlet: `Unibeam Iron Man sấy cháy đen thui ${st.enemyLabel} rồi tan thành khói!`,
        weapon_mjolnir: `Sét Bifrost Mjolnir đánh giật cháy đen thui ${st.enemyLabel} bốc khói!`,
        weapon_cap_shield: `Khiên Vibranium đập lật nhào ${st.enemyLabel}, cháy đen thui rồi biến mất!`,
        weapon_web_shooter: `Kén tơ nhện quật sầm ${st.enemyLabel} xuống sàn, đen thui bốc khói tan biến!`,
        weapon_thanos_gauntlet: `Cú búng tay Vô Cực hóa tro đen thui ${st.enemyLabel} tan biến vào hư không!`,
        weapon_sword: `Omega X-Slash chém gục ${st.enemyLabel}, bùng lửa cháy đen rồi biến mất!`,
      };
      speak(
        elimLineMap[st.weaponId] ||
          `${wMeta.shortLabel} đã tiêu diệt cháy đen thui ${st.enemyLabel}!`
      );
    }
    return true;
  }

  if (st.phase === 'enemy_eliminated') {
    const elimDur = 1.65;
    const ep = Math.min(1, st.timer / elimDur);
    const knockDir = st.intruderX >= appState.posX ? 1 : -1;
    const isSnap = st.weaponId === 'weapon_thanos_gauntlet';

    // Hoạt ảnh tiêu diệt riêng biệt theo từng vũ khí trên chính cơ thể kẻ thù!
    let electricFlash: number | null = null;
    if (intruderDuckGroup) {
      if (st.weaponId === 'weapon_ironman_gauntlet') {
        // Sấy Unibeam: quay cuồng đẩy lùi trong khói đen
        st.intruderX += knockDir * 95 * delta * (1 - ep);
        intruderDuckGroup.rotation.y += delta * 18;
        intruderDuckGroup.rotation.z = knockDir * Math.sin(ep * Math.PI) * 0.65;
      } else if (st.weaponId === 'weapon_mjolnir') {
        // Sét giật điện: lơ lửng rung cực mạnh + chớp điện xanh-trắng rồi rớt cháy đen
        if (ep < 0.55) {
          st.hitBounceY = 34 + Math.sin(elapsed * 65) * 8;
          st.hitShakeTimer = 0.25;
          electricFlash = Math.sin(elapsed * 75) > 0 ? 0xe0f2fe : 0x070709;
        } else {
          st.hitBounceY = Math.max(0, st.hitBounceY - 190 * delta);
          intruderDuckGroup.rotation.z = THREE.MathUtils.lerp(intruderDuckGroup.rotation.z, knockDir * 1.45, delta * 9);
        }
      } else if (st.weaponId === 'weapon_cap_shield') {
        // Khiên đập lật nhào 720° rồi đập lưng xuống đất
        if (ep < 0.55) {
          const arc = ep / 0.55;
          st.intruderX += knockDir * 135 * delta;
          st.hitBounceY = Math.sin(arc * Math.PI) * 95;
          intruderDuckGroup.rotation.z = -knockDir * arc * Math.PI * 3.5;
        } else {
          st.hitBounceY = 0;
          if (!st.elimSlammed) {
            st.elimSlammed = true;
            playHeadbuttBonkSound(st.intruderX, true);
            spawnShockwave(st.intruderX, st.floorY, 0x18181b);
          }
          intruderDuckGroup.rotation.z = knockDir * Math.PI * 0.5;
        }
      } else if (st.weaponId === 'weapon_web_shooter') {
        // Kén tơ kéo bổng quay mòng rồi quật sầm xuống sàn
        if (ep < 0.45) {
          const u = ep / 0.45;
          st.hitBounceY = u * 115;
          intruderDuckGroup.rotation.y += delta * 24;
          intruderDuckGroup.rotation.z = Math.sin(elapsed * 20) * 0.45;
        } else {
          const u = Math.min(1, (ep - 0.45) / 0.18);
          st.hitBounceY = (1 - u) * 115;
          if (u >= 1 && !st.elimSlammed) {
            st.elimSlammed = true;
            playLandSound(st.intruderX);
            playHeadbuttBonkSound(st.intruderX, true);
            spawnShockwave(st.intruderX, st.floorY, 0xf8fafc);
          }
          intruderDuckGroup.scale.set(1.22, Math.max(0.22, 1 - u * 0.65), 1.22);
        }
      } else if (st.weaponId === 'weapon_thanos_gauntlet') {
        // Cú Búng Tay: lơ lửng đông cứng, đen thui rồi kéo giãn tan thành tro bay lên
        st.hitBounceY = 18 + ep * 52;
        st.hitShakeTimer = 0.2;
        intruderDuckGroup.rotation.y += delta * 2.5;
      } else {
        // Kiếm X-Slash: khựng anime 0.25s -> lật gục cháy đen
        if (ep < 0.22) {
          st.hitShakeTimer = 0.2;
        } else {
          const u = (ep - 0.22) / 0.78;
          st.intruderX += knockDir * 70 * delta * (1 - u);
          intruderDuckGroup.rotation.z = -knockDir * Math.min(1.5, u * 2.4);
          intruderDuckGroup.rotation.y += delta * 8 * (1 - u);
        }
      }

      // Hiệu ứng cháy ĐEN THUI và mờ dần biến mất!
      const charFactor = Math.min(1, ep * 2.2);
      const fadeOpacity = ep < 0.56 ? 1 : Math.max(0, 1 - (ep - 0.56) / 0.44);
      applyCharredBlackVisual(intruderDuckGroup, charFactor, fadeOpacity, electricFlash);

      if (ep >= 0.58) {
        const vanishU = (ep - 0.58) / 0.42;
        const shrink = Math.max(0.04, 1 - vanishU * 0.92);
        if (st.weaponId === 'weapon_web_shooter' && st.elimSlammed) {
          intruderDuckGroup.scale.set(1.2 * shrink, 0.32 * shrink, 1.2 * shrink);
        } else if (isSnap) {
          intruderDuckGroup.scale.set(shrink * 0.85, shrink * 1.25, shrink * 0.85);
        } else {
          intruderDuckGroup.scale.setScalar(shrink);
        }
      }
    }

    // Khói đen đặc + than hồng / bụi tro Thanos bốc liên tục cho tới khi biến mất
    st.elimSmokeTimer += delta;
    if (st.elimSmokeTimer >= 0.14) {
      st.elimSmokeTimer = 0;
      spawnCharredSmokeAndEmbers(st.intruderX, st.intruderY - st.hitBounceY * s, s, isSnap);
    }

    appState.setState('WAVING');

    if (st.timer >= elimDur) {
      // Màn khói đen cuối cùng khi kẻ thù biến mất hoàn toàn
      spawnCharredSmokeAndEmbers(st.intruderX, st.intruderY, s * 1.25, isSnap);
      spawnShockwave(st.intruderX, st.intruderY - 35 * s, 0x18181b);
      if (enemyMicroDuckVisuals) {
        setRlRivalActive(false);
        enemyMicroDuckVisuals = null;
      }
      enemyOrionVisuals = null;
      enemyJumperVisuals = null;
      disposeThreeGroup(intruderDuckGroup);
      intruderDuckGroup = null;
      clearAllLaserBolts();
      // Tiêu diệt xong -> lập tức cất vũ khí tạm, khôi phục đúng theo cài đặt trong Tủ Phụ Kiện!
      restoreSavedWeaponAccessory(false);
      st.phase = 'winner_celebration';
      st.timer = 0;

      triggerRandomSpecial3DEffect(appState.posX, appState.posY, 'cyber_fireworks');
      showWinnerVictoryBanner(appState.posX, appState.posY);
      playSuccessChimeSound(appState.posX);
      appState.changeMood(8);
      appState.setExpression('happy', 3.5);
      appState.setState('DANCING');
      const winWeapon = getAccessoryCatalogItem(st.weaponId);
      speak(`WINNER! Đã dùng ${winWeapon.shortLabel} tiêu diệt ${st.enemyLabel}, bảo vệ lãnh thổ thành công!`);
    }
    return true;
  }

  // phase === 'winner_celebration'
  appState.setState('DANCING');
  if (heroSwordGroup) {
    heroSwordGroup.rotation.z = Math.sin(elapsed * 10) * 0.25;
  }
  if (heroGunGroup) {
    heroGunGroup.rotation.x = -0.6 + Math.sin(elapsed * 10) * 0.2;
  }
  if (Math.random() < delta * 6) {
    spawnParticles(appState.posX, appState.posY - 135 * s, 2, 0xfacc15);
  }
  if (st.timer >= 2.2) {
    disposeTerritoryDefense();
    appState.nextRoamDuration = appState.getAutoActionDelay();
    appState.setState('IDLE');
  }
  return true;
}

export function isGooseModeActive(): boolean {
  return territoryState !== null;
}

export function hasRhythmGooseVisuals(): boolean {
  return (
    territoryState !== null ||
    hasActiveTerritoryWeaponVfx() ||
    footprints.length > 0 ||
    laserBolts.length > 0 ||
    intruderDuckGroup !== null ||
    Boolean(audioEqStage?.group.visible)
  );
}

export function updateRhythmAndGoose(delta: number, elapsed: number) {
  if (isP2pSessionActive()) {
    appState.rhythmIntensity = 0;
    appState.isSystemMusicPlaying = false;
    if (audioEqStage) audioEqStage.group.visible = false;
    return;
  }
  stepAudioEqualizer3D(delta, elapsed);
  // 1. Tính tốc độ gõ phím thực tế theo từng frame
  if (lastKeyPressTotal < 0) {
    lastKeyPressTotal = appState.keyPressTotal;
  } else if (appState.keyPressTotal > lastKeyPressTotal) {
    const pressedDelta = Math.min(10, appState.keyPressTotal - lastKeyPressTotal);
    lastKeyPressTotal = appState.keyPressTotal;
    typingKps = Math.min(14, typingKps + pressedDelta * 1.4);
  }
  typingKps = Math.max(0, typingKps - delta * 4.5);

  if (manualBeatTimer > 0) manualBeatTimer = Math.max(0, manualBeatTimer - delta);
  if (typingReactionCooldown > 0) typingReactionCooldown = Math.max(0, typingReactionCooldown - delta);
  if (musicReactionCooldown > 0) musicReactionCooldown = Math.max(0, musicReactionCooldown - delta);
  if (territoryCooldown > 0) territoryCooldown = Math.max(0, territoryCooldown - delta);

  const audioBoost = appState.systemAudioPeak * 1.35;
  const typingBoost = Math.min(1.0, typingKps / 7.0);
  const manualBoost = manualBeatTimer > 0 ? 0.78 : 0;
  appState.rhythmIntensity = Math.min(1.0, Math.max(audioBoost, typingBoost, manualBoost));

  // 2. Nhún nhảy & bắn hạt theo nhịp nhạc / gõ phím
  if (
    appState.rhythmIntensity > 0.12 &&
    (appState.state === 'IDLE' || appState.state === 'SITTING_WINDOW' || appState.state === 'WALKING')
  ) {
    appState.squashY = 1.0 + Math.sin(elapsed * 14) * 0.08 * appState.rhythmIntensity;
    appState.squashX = 1.0 - Math.sin(elapsed * 14) * 0.05 * appState.rhythmIntensity;

    rhythmSparkTimer += delta;
    if (rhythmSparkTimer >= 0.35) {
      rhythmSparkTimer = 0;
      const colors = [0x38bdf8, 0xf472b6, 0x34d399, 0xfacc15];
      spawnParticles(
        appState.posX + (Math.random() - 0.5) * 28,
        appState.posY - 95 * appState.modelScale,
        2,
        colors[Math.floor(Math.random() * colors.length)]
      );
    }
  }

  const canRunAmbient =
    !appState.isChatOpen &&
    !appState.isChatting &&
    !appState.isP2pArenaOpen &&
    !isP2pSessionActive();
  const canAutoBeat =
    canRunAmbient && appState.autoRoamEnabled && appState.isAutoBehaviorEnabled('beat_dance');

  // Phát hiện gõ phím liên tục -> cổ vũ & thỉnh thoảng đội phụ kiện 3D
  if (canAutoBeat && typingKps >= 3.0) {
    continuousTypingTimer += delta;
    if (continuousTypingTimer > 4.5 && typingReactionCooldown <= 0) {
      typingReactionCooldown = 75.0;
      continuousTypingTimer = 0;
      appState.setExpression('happy', 3.5);
      appState.changeMood(4);
      spawnParticles(appState.posX, appState.posY - 100, 10, 0x34d399);
      if (
        appState.isAutoBehaviorEnabled('accessory_hat') &&
        appState.activeHeadAccessory === 'none' &&
        !isCostumeAccessory(appState.activeAccessory) &&
        Math.random() < 0.35
      ) {
        equipAccessory3D('random', false);
        temporaryHatTimer = 45.0;
      }
      speak('[NHỊP GÕ PHÍM] Tốc độ gõ phím cực đỉnh! MicroDuck nhịp tay cổ vũ bạn đây!');
    }
  } else {
    continuousTypingTimer = Math.max(0, continuousTypingTimer - delta * 2);
  }

  // Phát hiện nhạc hệ thống liên tục -> tự động Dance theo điệu nhạc
  if (canAutoBeat && appState.systemAudioPeak > 0.08) {
    continuousMusicTimer += delta;
    if (
      continuousMusicTimer > 6.0 &&
      musicReactionCooldown <= 0 &&
      !isDesktopIconTaskActive() &&
      appState.state === 'IDLE'
    ) {
      musicReactionCooldown = 85.0;
      continuousMusicTimer = 0;
      appState.setState('DANCING');
      appState.setExpression('happy', 4.0);
      appState.changeMood(5);
      spawnShockwave(appState.posX, appState.posY - 10, 0xf472b6);
      if (
        appState.isAutoBehaviorEnabled('accessory_hat') &&
        appState.activeHeadAccessory === 'none' &&
        !isCostumeAccessory(appState.activeAccessory) &&
        Math.random() < 0.35
      ) {
        equipAccessory3D('random', false);
        temporaryHatTimer = 45.0;
      }
      speak('[BEAT DANCE] Phát hiện nhạc hệ thống sôi động! Quẩy theo điệu Bass thôi!');
    }
  } else {
    continuousMusicTimer = Math.max(0, continuousMusicTimer - delta * 2);
  }

  // 3. Tự động đội phụ kiện 3D ngẫu nhiên theo thời gian nếu đang IDLE
  if (
    canRunAmbient &&
    appState.autoRoamEnabled &&
    appState.isAutoBehaviorEnabled('accessory_hat') &&
    !isDesktopIconTaskActive() &&
    appState.state !== 'SWIMMING'
  ) {
    if (temporaryHatTimer > 0) {
      if (isCostumeAccessory(appState.activeAccessory)) {
        temporaryHatTimer = 0;
      } else {
        temporaryHatTimer -= delta;
        if (temporaryHatTimer <= 0 && appState.activeHeadAccessory !== 'none') {
          clearAccessorySlot3D('head', false);
        }
      }
    } else if (appState.activeHeadAccessory === 'none' && appState.activeCostume === 'none') {
      ambientRoamHatElapsed += delta;
      if (ambientRoamHatElapsed >= 220.0) {
        ambientRoamHatElapsed = 0;
        equipAccessory3D('random', false);
        temporaryHatTimer = 45.0;
      }
    }
  }

  // 4. Thỉnh thoảng có vịt lạ lẻn vào lãnh thổ để bảo vệ màn hình (chỉ chạy khi không có hiệu ứng nào khác đang diễn ra)
  if (
    canRunAmbient &&
    appState.autoRoamEnabled &&
    appState.randomFeatureEnabled &&
    appState.isAutoBehaviorEnabled('territory_defense') &&
    !territoryState &&
    territoryCooldown <= 0 &&
    !isAnotherEffectBusyForTerritory()
  ) {
    triggerTerritoryDefenseMode(false);
  }

  // 5. Cập nhật dấu chân 3D mờ dần trên màn hình
  for (let i = footprints.length - 1; i >= 0; i--) {
    const f = footprints[i];
    f.life += delta;
    if (f.life >= f.maxLife) {
      scene.remove(f.mesh);
      f.mesh.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
      footprints.splice(i, 1);
      continue;
    }
    const alpha = Math.max(0, (1 - f.life / f.maxLife) * 0.85);
    f.mesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        (obj.material as THREE.MeshBasicMaterial).opacity = alpha;
      }
    });
  }

  if (gooseActiveTimer > 0) {
    gooseActiveTimer = Math.max(0, gooseActiveTimer - delta);
    if (appState.state === 'WALKING' || appState.state === 'PULLING') {
      footprintSpawnTimer += delta;
      if (footprintSpawnTimer >= 0.24) {
        footprintSpawnTimer = 0;
        spawnDuckFootprint(appState.posX, appState.posY, appState.walkDir);
      }
    }
  }

  // 6. Điều phối Bảo vệ Lãnh thổ (Random vũ khí 3D + hoạt ảnh chiến đấu)
  stepTerritoryDefense(delta, elapsed);
}

