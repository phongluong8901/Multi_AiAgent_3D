/**
 * mapArcadeGame.ts - Duck City 3D Street Arcade Engine
 *
 * 3 distinct, replayable street mini-games directly on real city maps:
 * - 'treasure': 60s Combo Rush with 10 street stars + 3 Power-ups (Magnet, Turbo, +12s) + wave respawn
 * - 'escape':   Duck Escape vs 3D Red Patrol Drones (3 hearts, Q Shockwave stun, survival + star score)
 * - (Checkpoint Race continues via mapDuckBridge + enhanced gate boost & S/A/B rank)
 */
import { computeBearingDeg, haversineDistanceMeters } from './mapData';

export type ArcadeGameMode = 'none' | 'treasure' | 'escape';
export type ArcadePowerupKind = 'magnet' | 'turbo' | 'time';

export interface ArcadeStarEntity {
  id: string;
  lng: number;
  lat: number;
  collected: boolean;
  value: number;
}

export interface ArcadePowerupEntity {
  id: string;
  lng: number;
  lat: number;
  kind: ArcadePowerupKind;
  collected: boolean;
}

export interface ArcadeDroneEntity {
  id: number;
  lng: number;
  lat: number;
  altitudeM: number;
  headingDeg: number;
  stunTimerSec: number;
  speedMps: number;
}

export interface ArcadeGameSnapshot {
  mode: ArcadeGameMode;
  active: boolean;
  finished: boolean;
  score: number;
  bestScore: number;
  combo: number;
  comboTimerSec: number;
  timeLeftSec: number;
  survivedSec: number;
  hearts: number;
  maxHearts: number;
  invulnSec: number;
  wave: number;
  magnetSec: number;
  turboSec: number;
  shockwaveSec: number;
  rank: 'S' | 'A' | 'B' | 'C' | null;
  stars: ArcadeStarEntity[];
  powerups: ArcadePowerupEntity[];
  drones: ArcadeDroneEntity[];
  nearestTargetDistM: number;
  nearestTargetBearingDeg: number;
  hasNearestTarget: boolean;
  statusBanner: string;
}

const BEST_SCORE_STORAGE = 'mate_map_arcade_best_v1';

function loadBestScore(mode: 'treasure' | 'escape'): number {
  try {
    const raw = localStorage.getItem(BEST_SCORE_STORAGE);
    if (!raw) return 0;
    const obj = JSON.parse(raw) as Record<string, number>;
    return typeof obj[mode] === 'number' && Number.isFinite(obj[mode]) ? obj[mode] : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(mode: 'treasure' | 'escape', score: number) {
  try {
    const raw = localStorage.getItem(BEST_SCORE_STORAGE);
    const obj = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    if (score > (obj[mode] || 0)) {
      obj[mode] = Math.round(score);
      localStorage.setItem(BEST_SCORE_STORAGE, JSON.stringify(obj));
    }
  } catch {
    // ignore
  }
}

export function createEmptyArcadeSnapshot(): ArcadeGameSnapshot {
  return {
    mode: 'none',
    active: false,
    finished: false,
    score: 0,
    bestScore: 0,
    combo: 1,
    comboTimerSec: 0,
    timeLeftSec: 0,
    survivedSec: 0,
    hearts: 3,
    maxHearts: 3,
    invulnSec: 0,
    wave: 1,
    magnetSec: 0,
    turboSec: 0,
    shockwaveSec: 0,
    rank: null,
    stars: [],
    powerups: [],
    drones: [],
    nearestTargetDistM: 0,
    nearestTargetBearingDeg: 0,
    hasNearestTarget: false,
    statusBanner: '',
  };
}

export type OpenStreetSnapFn = (lng: number, lat: number) => { lng: number; lat: number };

function spawnStreetPoint(
  centerLng: number,
  centerLat: number,
  minDistM: number,
  maxDistM: number,
  angleRad: number,
  snapOpen?: OpenStreetSnapFn
): { lng: number; lat: number } {
  const cosLat = Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));
  const dist = minDistM + Math.random() * Math.max(10, maxDistM - minDistM);
  const lng = centerLng + (Math.sin(angleRad) * dist) / (111320 * cosLat);
  const lat = centerLat + (Math.cos(angleRad) * dist) / 111320;
  return snapOpen ? snapOpen(lng, lat) : { lng, lat };
}

export function spawnArcadeWave(
  centerLng: number,
  centerLat: number,
  wave: number,
  snapOpen?: OpenStreetSnapFn
): { stars: ArcadeStarEntity[]; powerups: ArcadePowerupEntity[] } {
  const stars: ArcadeStarEntity[] = [];
  const starCount = 10;
  for (let i = 0; i < starCount; i++) {
    const ang = (i / starCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
    const pt = spawnStreetPoint(centerLng, centerLat, 35, 165, ang, snapOpen);
    stars.push({
      id: `star_${wave}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      lng: pt.lng,
      lat: pt.lat,
      collected: false,
      value: 100,
    });
  }

  const kinds: ArcadePowerupKind[] = ['magnet', 'turbo', 'time'];
  const powerups: ArcadePowerupEntity[] = kinds.map((kind, idx) => {
    const ang = (idx / kinds.length) * Math.PI * 2 + 0.6 + Math.random() * 0.5;
    const pt = spawnStreetPoint(centerLng, centerLat, 55, 150, ang, snapOpen);
    return {
      id: `pw_${wave}_${kind}_${Math.random().toString(36).slice(2, 6)}`,
      lng: pt.lng,
      lat: pt.lat,
      kind,
      collected: false,
    };
  });

  return { stars, powerups };
}

export function spawnPatrolDrones(
  centerLng: number,
  centerLat: number,
  count = 3
): ArcadeDroneEntity[] {
  const drones: ArcadeDroneEntity[] = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + 0.4;
    const pt = spawnStreetPoint(centerLng, centerLat, 95, 130, ang);
    drones.push({
      id: i + 1,
      lng: pt.lng,
      lat: pt.lat,
      altitudeM: 6.5 + (i % 2) * 2.5,
      headingDeg: ((ang * 180) / Math.PI + 180) % 360,
      stunTimerSec: 1.5, // Brief grace period at start
      speedMps: 10.5 + i * 1.4,
    });
  }
  return drones;
}

export function computeArcadeRank(mode: 'treasure' | 'escape', score: number): 'S' | 'A' | 'B' | 'C' {
  if (mode === 'treasure') {
    if (score >= 3200) return 'S';
    if (score >= 2000) return 'A';
    if (score >= 1000) return 'B';
    return 'C';
  }
  if (score >= 2400) return 'S';
  if (score >= 1400) return 'A';
  if (score >= 700) return 'B';
  return 'C';
}

export function createStartedArcadeState(
  mode: 'treasure' | 'escape',
  centerLng: number,
  centerLat: number,
  snapOpen?: OpenStreetSnapFn
): ArcadeGameSnapshot {
  const waveData = spawnArcadeWave(centerLng, centerLat, 1, snapOpen);
  const drones = mode === 'escape' ? spawnPatrolDrones(centerLng, centerLat, 3) : [];
  return {
    mode,
    active: true,
    finished: false,
    score: 0,
    bestScore: loadBestScore(mode),
    combo: 1,
    comboTimerSec: 0,
    timeLeftSec: mode === 'treasure' ? 60 : 0,
    survivedSec: 0,
    hearts: 3,
    maxHearts: 3,
    invulnSec: 2.0,
    wave: 1,
    magnetSec: 0,
    turboSec: 0,
    shockwaveSec: 0,
    rank: null,
    stars: waveData.stars,
    powerups: mode === 'escape' ? waveData.powerups.filter((p) => p.kind !== 'time') : waveData.powerups,
    drones,
    nearestTargetDistM: 0,
    nearestTargetBearingDeg: 0,
    hasNearestTarget: false,
    statusBanner:
      mode === 'treasure'
        ? 'Săn Sao Combo 60s! Nhặt liên tiếp để nhân x5 điểm + Hộp Năng Lượng!'
        : 'Trốn Drone 3D! Lách tòa nhà, nhảy lên mái (Space) & bấm Q tung Sóng Xung Kích đẩy lùi Drone!',
  };
}

export interface ArcadeStepCallbacks {
  onStarCollected?: (pts: number, combo: number) => void;
  onPowerupCollected?: (kind: ArcadePowerupKind) => void;
  onWaveCleared?: (nextWave: number) => void;
  onDroneHit?: (heartsLeft: number) => void;
  onGameFinished?: (snap: ArcadeGameSnapshot) => void;
  snapOpen?: OpenStreetSnapFn;
}

export function stepArcadeGame(
  state: ArcadeGameSnapshot,
  playerLng: number,
  playerLat: number,
  playerAltM: number,
  dt: number,
  cbs: ArcadeStepCallbacks
): boolean {
  if (!state.active || state.finished || state.mode === 'none') return false;

  let dirty = false;

  if (state.comboTimerSec > 0) {
    state.comboTimerSec = Math.max(0, state.comboTimerSec - dt);
    if (state.comboTimerSec <= 0 && state.combo > 1) {
      state.combo = 1;
      dirty = true;
    }
  }
  if (state.magnetSec > 0) state.magnetSec = Math.max(0, state.magnetSec - dt);
  if (state.turboSec > 0) state.turboSec = Math.max(0, state.turboSec - dt);
  if (state.invulnSec > 0) state.invulnSec = Math.max(0, state.invulnSec - dt);
  if (state.shockwaveSec > 0) state.shockwaveSec = Math.max(0, state.shockwaveSec - dt);

  if (state.mode === 'treasure') {
    state.timeLeftSec = Math.max(0, state.timeLeftSec - dt);
    if (state.timeLeftSec <= 0) {
      state.active = false;
      state.finished = true;
      state.rank = computeArcadeRank('treasure', state.score);
      if (state.score > state.bestScore) {
        state.bestScore = Math.round(state.score);
        saveBestScore('treasure', state.bestScore);
      }
      state.statusBanner = `Hết giờ! Tổng điểm: ${Math.round(state.score)} (Hạng ${state.rank})`;
      cbs.onGameFinished?.(state);
      return true;
    }
  } else if (state.mode === 'escape') {
    state.survivedSec += dt;
    state.score += dt * 18;
  }

  const cosLat = Math.max(0.2, Math.cos((playerLat * Math.PI) / 180));
  const metersPerDegLng = 111320 * cosLat;

  // 1. Stars + Magnet Pull + Collection
  let remainingStars = 0;
  let nearestDist = Infinity;
  let nearestBearing = 0;

  for (const star of state.stars) {
    if (star.collected) continue;
    let dist = haversineDistanceMeters(playerLng, playerLat, star.lng, star.lat);

    // Magnet pulls nearby stars rapidly toward player!
    if (state.magnetSec > 0 && dist < 54 && dist > 1) {
      const pull = Math.min(dist, 34 * dt);
      const frac = pull / dist;
      star.lng += (playerLng - star.lng) * frac;
      star.lat += (playerLat - star.lat) * frac;
      dist = Math.max(0, dist - pull);
    }

    const collectRadius = state.magnetSec > 0 ? 22 : 17;
    if (dist <= collectRadius) {
      star.collected = true;
      state.combo = Math.min(5, state.comboTimerSec > 0 ? state.combo + 1 : 1);
      state.comboTimerSec = 6.5;
      const pts = star.value * state.combo;
      state.score += pts;
      if (state.score > state.bestScore) {
        state.bestScore = Math.round(state.score);
      }
      cbs.onStarCollected?.(pts, state.combo);
      dirty = true;
      continue;
    }

    remainingStars++;
    if (dist < nearestDist) {
      nearestDist = dist;
      nearestBearing = computeBearingDeg(playerLng, playerLat, star.lng, star.lat);
    }
  }

  // 2. Power-ups Collection
  for (const pw of state.powerups) {
    if (pw.collected) continue;
    const dist = haversineDistanceMeters(playerLng, playerLat, pw.lng, pw.lat);
    if (dist <= 18) {
      pw.collected = true;
      if (pw.kind === 'magnet') {
        state.magnetSec = 9.0;
        state.statusBanner = 'NAM CHÂM KÍCH HOẠT (9s): Tự hút sao quanh 54m!';
      } else if (pw.kind === 'turbo') {
        state.turboSec = 7.0;
        state.statusBanner = 'TURBO X2 KÍCH HOẠT (7s): Bứt tốc siêu thanh!';
      } else if (pw.kind === 'time') {
        state.timeLeftSec += 12;
        state.statusBanner = 'ĐỒNG HỒ (+12s): Đã cộng thêm 12 giây!';
      }
      state.score += 150;
      cbs.onPowerupCollected?.(pw.kind);
      dirty = true;
    }
  }

  // 3. Wave Clear -> Spawn Next Wave + Bonus!
  if (remainingStars === 0) {
    state.wave += 1;
    state.score += 400;
    if (state.mode === 'treasure') state.timeLeftSec += 8;
    const next = spawnArcadeWave(playerLng, playerLat, state.wave, cbs.snapOpen);
    state.stars = next.stars;
    state.powerups =
      state.mode === 'escape' ? next.powerups.filter((p) => p.kind !== 'time') : next.powerups;
    state.statusBanner = `ĐỢT ${state.wave}! +400 điểm thưởng${state.mode === 'treasure' ? ' (+8 giây)' : ''}!`;
    cbs.onWaveCleared?.(state.wave);
    dirty = true;
  }

  // 4. Patrol Drones Pursuit (Escape Mode)
  if (state.mode === 'escape') {
    const speedRamp = 1 + Math.min(0.75, state.survivedSec / 90);
    for (const drone of state.drones) {
      if (drone.stunTimerSec > 0) {
        drone.stunTimerSec = Math.max(0, drone.stunTimerSec - dt);
        drone.headingDeg = (drone.headingDeg + 420 * dt) % 360;
        continue;
      }

      const bearing = computeBearingDeg(drone.lng, drone.lat, playerLng, playerLat);
      drone.headingDeg = bearing;
      const dist = haversineDistanceMeters(drone.lng, drone.lat, playerLng, playerLat);
      const stepM = Math.min(dist, drone.speedMps * speedRamp * dt);
      const rad = (bearing * Math.PI) / 180;
      drone.lng += (Math.sin(rad) * stepM) / metersPerDegLng;
      drone.lat += (Math.cos(rad) * stepM) / 111320;
      // Smoothly match player's altitude slightly slower so jumping onto roofs helps evade!
      const targetAlt = Math.max(5.5, playerAltM + 4.5);
      drone.altitudeM += (targetAlt - drone.altitudeM) * Math.min(1, dt * 1.4);

      if (dist <= 11.5 && Math.abs(drone.altitudeM - (playerAltM + 4)) <= 9 && state.invulnSec <= 0) {
        state.hearts = Math.max(0, state.hearts - 1);
        state.invulnSec = 2.6;
        state.combo = 1;
        state.comboTimerSec = 0;
        // Push drone back 45m after hit
        const backRad = ((bearing + 180) * Math.PI) / 180;
        drone.lng += (Math.sin(backRad) * 45) / metersPerDegLng;
        drone.lat += (Math.cos(backRad) * 45) / 111320;
        drone.stunTimerSec = 1.6;
        cbs.onDroneHit?.(state.hearts);
        dirty = true;

        if (state.hearts <= 0) {
          state.active = false;
          state.finished = true;
          state.rank = computeArcadeRank('escape', state.score);
          if (state.score > state.bestScore) {
            state.bestScore = Math.round(state.score);
            saveBestScore('escape', state.bestScore);
          }
          state.statusBanner = `Bị Drone bắt sau ${state.survivedSec.toFixed(1)}s! Điểm: ${Math.round(state.score)} (Hạng ${state.rank})`;
          cbs.onGameFinished?.(state);
          return true;
        }
      }
    }
  }

  state.hasNearestTarget = Number.isFinite(nearestDist);
  state.nearestTargetDistM = Number.isFinite(nearestDist) ? nearestDist : 0;
  state.nearestTargetBearingDeg = nearestBearing;
  return dirty;
}

/** Q Shockwave: Stuns & knocks back patrol drones within 48m and grabs nearby stars within 34m! */
export function triggerArcadeShockwave(
  state: ArcadeGameSnapshot,
  playerLng: number,
  playerLat: number
): { stunnedDrones: number; grabbedStars: number } {
  if (!state.active || state.finished) return { stunnedDrones: 0, grabbedStars: 0 };
  state.shockwaveSec = 0.75;
  const cosLat = Math.max(0.2, Math.cos((playerLat * Math.PI) / 180));
  const metersPerDegLng = 111320 * cosLat;

  let stunnedDrones = 0;
  for (const drone of state.drones) {
    const dist = haversineDistanceMeters(playerLng, playerLat, drone.lng, drone.lat);
    if (dist <= 52) {
      drone.stunTimerSec = 3.5;
      const awayDeg = computeBearingDeg(playerLng, playerLat, drone.lng, drone.lat);
      const rad = (awayDeg * Math.PI) / 180;
      drone.lng += (Math.sin(rad) * 42) / metersPerDegLng;
      drone.lat += (Math.cos(rad) * 42) / 111320;
      stunnedDrones++;
    }
  }

  let grabbedStars = 0;
  for (const star of state.stars) {
    if (star.collected) continue;
    const dist = haversineDistanceMeters(playerLng, playerLat, star.lng, star.lat);
    if (dist <= 34) {
      star.collected = true;
      state.combo = Math.min(5, state.comboTimerSec > 0 ? state.combo + 1 : 1);
      state.comboTimerSec = 6.5;
      state.score += star.value * state.combo;
      grabbedStars++;
    }
  }

  return { stunnedDrones, grabbedStars };
}
