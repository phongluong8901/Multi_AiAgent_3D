import type * as maplibregl from 'maplibre-gl';

const METERS_PER_DEG_LAT = 111320;

interface BuildingRing {
  /** Flattened [lng0, lat0, lng1, lat1, ...] */
  coords: number[];
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
  heightM: number;
}

export interface BuildingHitResult {
  hit: boolean;
  pushEastM: number;
  pushNorthM: number;
  normalEast: number;
  normalNorth: number;
  wallHeightM: number;
}

export interface BuildingStepResolution {
  lng: number;
  lat: number;
  blocked: boolean;
  slid: boolean;
  wallHeightM: number;
}

export interface MapBuildingCollider {
  refresh: (force?: boolean, centerLng?: number, centerLat?: number) => void;
  testCollision: (lng: number, lat: number, radiusM: number, altitudeM: number) => BuildingHitResult;
  resolveStep: (
    curLng: number,
    curLat: number,
    candLng: number,
    candLat: number,
    radiusM: number,
    altitudeM: number
  ) => BuildingStepResolution;
  findNearestOpenPoint: (
    lng: number,
    lat: number,
    radiusM: number,
    altitudeM?: number
  ) => { lng: number; lat: number; moved: boolean };
  getRoofAltitudeAt: (lng: number, lat: number) => number;
  computeSmartSteerHeading: (
    curLng: number,
    curLat: number,
    desiredHeadingDeg: number,
    prevHeadingDeg: number,
    radiusM: number,
    altitudeM: number
  ) => { headingDeg: number; detouring: boolean };
  getCachedCount: () => number;
}

function pointInRing(lng: number, lat: number, coords: number[]): boolean {
  let inside = false;
  const n = coords.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const xi = coords[i];
    const yi = coords[i + 1];
    const xj = coords[j];
    const yj = coords[j + 1];
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function closestPointOnSegmentMeters(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { cx: number; cy: number; distSq: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq <= 1e-9) {
    const dx = px - ax;
    const dy = py - ay;
    return { cx: ax, cy: ay, distSq: dx * dx + dy * dy };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / abLenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  return { cx, cy, distSq: dx * dx + dy * dy };
}

function discoverBuildingSources(map: maplibregl.Map): Array<{ sourceId: string; sourceLayer: string }> {
  const results: Array<{ sourceId: string; sourceLayer: string }> = [];
  const seen = new Set<string>();
  const add = (sourceId: string, sourceLayer: string) => {
    const key = `${sourceId}::${sourceLayer}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ sourceId, sourceLayer });
  };

  try {
    const style = map.getStyle();
    if (!style) return results;

    // 1. Check existing layers referencing a building source-layer
    for (const layer of style.layers || []) {
      const l = layer as { source?: string; 'source-layer'?: string; id?: string };
      if (l.source && l['source-layer']) {
        const sl = l['source-layer'].toLowerCase();
        if (sl === 'building' || sl === 'buildings' || sl.includes('building')) {
          add(l.source, l['source-layer']);
        }
      }
    }

    // 2. Also probe well-known vector sources if loaded
    const sources = style.sources || {};
    for (const knownId of ['openfreemap-3d-buildings', 'openmaptiles', 'carto', 'composite']) {
      if (sources[knownId] && (sources[knownId] as { type?: string }).type === 'vector') {
        add(knownId, 'building');
      }
    }
  } catch {
    // ignore while style is transitioning
  }

  return results;
}

interface BuildingGeomLike {
  type?: string;
  coordinates?: unknown;
}

function extractRingsFromGeometry(
  geom: BuildingGeomLike | undefined,
  heightM: number,
  out: BuildingRing[],
  dedupeSet: Set<string>
) {
  if (!geom || !geom.coordinates) return;
  const pushOuterRing = (ring: number[][]) => {
    if (!ring || ring.length < 3) return;
    let minLng = Infinity;
    let minLat = Infinity;
    let maxLng = -Infinity;
    let maxLat = -Infinity;
    const flat: number[] = [];
    // Skip duplicate closing vertex if identical to start
    const lastIdx =
      ring.length > 3 &&
      ring[0][0] === ring[ring.length - 1][0] &&
      ring[0][1] === ring[ring.length - 1][1]
        ? ring.length - 1
        : ring.length;
    for (let i = 0; i < lastIdx; i++) {
      const lng = ring[i][0];
      const lat = ring[i][1];
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
      flat.push(lng, lat);
      if (lng < minLng) minLng = lng;
      if (lat < minLat) minLat = lat;
      if (lng > maxLng) maxLng = lng;
      if (lat > maxLat) maxLat = lat;
    }
    if (flat.length < 6) return;

    // Ignore giant degenerate polygons (> 600m across)
    if (maxLat - minLat > 0.006 || maxLng - minLng > 0.007) return;

    const dedupeKey = `${Math.round(minLng * 1e5)}_${Math.round(minLat * 1e5)}_${Math.round(maxLng * 1e5)}_${Math.round(maxLat * 1e5)}`;
    if (dedupeSet.has(dedupeKey)) return;
    dedupeSet.add(dedupeKey);

    out.push({
      coords: flat,
      minLng,
      minLat,
      maxLng,
      maxLat,
      heightM,
    });
  };

  if (geom.type === 'Polygon') {
    const rings = geom.coordinates as number[][][];
    if (rings[0]) pushOuterRing(rings[0]);
  } else if (geom.type === 'MultiPolygon') {
    const polys = geom.coordinates as number[][][][];
    for (const poly of polys) {
      if (poly[0]) pushOuterRing(poly[0]);
    }
  }
}

/**
 * Spatial Vector Building Collider cho MapLibre GL (hoạt động độc lập với góc nghiêng 3D camera,
 * dùng chân đế GeoJSON Polygon thật + Circle-vs-Polygon + Vector Wall Sliding).
 */
export function createMapBuildingCollider(map: maplibregl.Map): MapBuildingCollider {
  let cachedRings: BuildingRing[] = [];
  let lastRefreshMs = 0;
  let lastCenterLng = 0;
  let lastCenterLat = 0;

  const refresh = (force = false, centerLng?: number, centerLat?: number) => {
    const now = performance.now();
    const c = map.getCenter();
    const refLng = centerLng ?? c.lng;
    const refLat = centerLat ?? c.lat;
    const movedDeg = Math.hypot(refLng - lastCenterLng, refLat - lastCenterLat);

    if (!force && now - lastRefreshMs < 650 && movedDeg < 0.00035 && cachedRings.length > 0) {
      return;
    }
    lastRefreshMs = now;
    lastCenterLng = refLng;
    lastCenterLat = refLat;

    const sources = discoverBuildingSources(map);
    if (sources.length === 0) return;

    const nextRings: BuildingRing[] = [];
    const dedupeSet = new Set<string>();
    // Keep buildings within ~420m of reference point for blazing fast checks
    const latWindow = 0.0042;
    const lngWindow = 0.0048;

    for (const { sourceId, sourceLayer } of sources) {
      let features: Array<{ properties?: Record<string, unknown> | null; geometry?: BuildingGeomLike }> = [];
      try {
        features = map.querySourceFeatures(sourceId, { sourceLayer }) as unknown as Array<{
          properties?: Record<string, unknown> | null;
          geometry?: BuildingGeomLike;
        }>;
      } catch {
        continue;
      }
      if (!features || features.length === 0) continue;

      for (const f of features) {
        const props = (f.properties || {}) as Record<string, unknown>;
        const rawH = Number(props.render_height ?? props.height ?? props.levels ?? 18);
        const heightM = Number.isFinite(rawH) && rawH > 2 ? Math.max(8, rawH) : 18;
        const beforeLen = nextRings.length;
        extractRingsFromGeometry(f.geometry, heightM, nextRings, dedupeSet);
        // Quick spatial filter on newly added rings
        for (let i = nextRings.length - 1; i >= beforeLen; i--) {
          const r = nextRings[i];
          if (
            r.maxLat < refLat - latWindow ||
            r.minLat > refLat + latWindow ||
            r.maxLng < refLng - lngWindow ||
            r.minLng > refLng + lngWindow
          ) {
            nextRings.splice(i, 1);
          }
        }
      }
      if (nextRings.length > 0) break;
    }

    if (nextRings.length > 0 || force) {
      cachedRings = nextRings;
    }
  };

  const testCollision = (
    lng: number,
    lat: number,
    radiusM: number,
    altitudeM: number
  ): BuildingHitResult => {
    refresh(false, lng, lat);
    if (cachedRings.length === 0) {
      return { hit: false, pushEastM: 0, pushNorthM: 0, normalEast: 0, normalNorth: 0, wallHeightM: 0 };
    }

    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const metersPerDegLng = METERS_PER_DEG_LAT * cosLat;
    const padLat = (radiusM + 1.5) / METERS_PER_DEG_LAT;
    const padLng = (radiusM + 1.5) / metersPerDegLng;

    let totalPushE = 0;
    let totalPushN = 0;
    let bestPenetration = 0;
    let bestNormalE = 0;
    let bestNormalN = 0;
    let maxWallHeightM = 0;
    let anyHit = false;

    for (let i = 0; i < cachedRings.length; i++) {
      const b = cachedRings[i];
      // Flying strictly above the roof clears this building
      if (altitudeM >= b.heightM + 0.8) continue;
      if (
        lng < b.minLng - padLng ||
        lng > b.maxLng + padLng ||
        lat < b.minLat - padLat ||
        lat > b.maxLat + padLat
      ) {
        continue;
      }

      const coords = b.coords;
      const inside = pointInRing(lng, lat, coords);

      let minDistSq = Infinity;
      let bestCx = 0;
      let bestCy = 0;

      const n = coords.length;
      for (let k = 0; k < n; k += 2) {
        const nextK = (k + 2) % n;
        const ax = (coords[k] - lng) * metersPerDegLng;
        const ay = (coords[k + 1] - lat) * METERS_PER_DEG_LAT;
        const bx = (coords[nextK] - lng) * metersPerDegLng;
        const by = (coords[nextK + 1] - lat) * METERS_PER_DEG_LAT;

        const res = closestPointOnSegmentMeters(0, 0, ax, ay, bx, by);
        if (res.distSq < minDistSq) {
          minDistSq = res.distSq;
          bestCx = res.cx;
          bestCy = res.cy;
        }
      }

      const dist = Math.sqrt(minDistSq);
      if (!inside && dist >= radiusM) continue;

      anyHit = true;
      if (b.heightM > maxWallHeightM) maxWallHeightM = b.heightM;

      let nx = 0;
      let ny = 0;
      let penetration = 0;

      if (inside) {
        // Point is inside polygon: push OUT toward closest edge
        if (dist > 1e-5) {
          nx = bestCx / dist;
          ny = bestCy / dist;
        } else {
          nx = 1;
          ny = 0;
        }
        penetration = dist + radiusM + 0.25;
      } else {
        // Circle overlaps edge from outside: push AWAY from closest point on edge
        if (dist > 1e-5) {
          nx = -bestCx / dist;
          ny = -bestCy / dist;
        } else {
          nx = 1;
          ny = 0;
        }
        penetration = radiusM - dist + 0.08;
      }

      totalPushE += nx * penetration;
      totalPushN += ny * penetration;
      if (penetration > bestPenetration) {
        bestPenetration = penetration;
        bestNormalE = nx;
        bestNormalN = ny;
      }
    }

    if (!anyHit) {
      return { hit: false, pushEastM: 0, pushNorthM: 0, normalEast: 0, normalNorth: 0, wallHeightM: 0 };
    }

    const pLen = Math.hypot(totalPushE, totalPushN);
    return {
      hit: true,
      pushEastM: totalPushE,
      pushNorthM: totalPushN,
      normalEast: pLen > 1e-5 ? totalPushE / pLen : bestNormalE,
      normalNorth: pLen > 1e-5 ? totalPushN / pLen : bestNormalN,
      wallHeightM: maxWallHeightM,
    };
  };

  const resolveStep = (
    curLng: number,
    curLat: number,
    candLng: number,
    candLat: number,
    radiusM: number,
    altitudeM: number
  ): BuildingStepResolution => {
    const directHit = testCollision(candLng, candLat, radiusM, altitudeM);
    if (!directHit.hit) {
      return { lng: candLng, lat: candLat, blocked: false, slid: false, wallHeightM: 0 };
    }

    const cosLat = Math.max(0.2, Math.cos((curLat * Math.PI) / 180));
    const metersPerDegLng = METERS_PER_DEG_LAT * cosLat;
    const moveE = (candLng - curLng) * metersPerDegLng;
    const moveN = (candLat - curLat) * METERS_PER_DEG_LAT;

    // 1. True Vector Wall Sliding: project movement onto wall tangent + gentle pushout
    const nx = directHit.normalEast;
    const ny = directHit.normalNorth;
    const dot = moveE * nx + moveN * ny;
    const slideE = dot < 0 ? moveE - dot * nx : moveE;
    const slideN = dot < 0 ? moveN - dot * ny : moveN;

    if (Math.hypot(slideE, slideN) > 1e-4) {
      const sLng = curLng + (slideE + nx * 0.06) / metersPerDegLng;
      const sLat = curLat + (slideN + ny * 0.06) / METERS_PER_DEG_LAT;
      const slideCheck = testCollision(sLng, sLat, radiusM, altitudeM);
      if (!slideCheck.hit) {
        return {
          lng: sLng,
          lat: sLat,
          blocked: false,
          slid: true,
          wallHeightM: directHit.wallHeightM,
        };
      }
      // Corner case (2 walls meeting): try pure slide without pushout or second tangent pass
      const s2Lng = curLng + slideE / metersPerDegLng;
      const s2Lat = curLat + slideN / METERS_PER_DEG_LAT;
      if (!testCollision(s2Lng, s2Lat, radiusM, altitudeM).hit) {
        return {
          lng: s2Lng,
          lat: s2Lat,
          blocked: false,
          slid: true,
          wallHeightM: directHit.wallHeightM,
        };
      }
    }

    // 2. Axis-aligned fallback slide
    if (!testCollision(candLng, curLat, radiusM, altitudeM).hit) {
      return {
        lng: candLng,
        lat: curLat,
        blocked: false,
        slid: true,
        wallHeightM: directHit.wallHeightM,
      };
    }
    if (!testCollision(curLng, candLat, radiusM, altitudeM).hit) {
      return {
        lng: curLng,
        lat: candLat,
        blocked: false,
        slid: true,
        wallHeightM: directHit.wallHeightM,
      };
    }

    // 3. If current position itself was somehow inside a wall, gently push outward
    const curHit = testCollision(curLng, curLat, radiusM * 0.85, altitudeM);
    if (curHit.hit) {
      const maxPush = Math.min(2.5, Math.hypot(curHit.pushEastM, curHit.pushNorthM));
      const pLng = curLng + (curHit.normalEast * maxPush) / metersPerDegLng;
      const pLat = curLat + (curHit.normalNorth * maxPush) / METERS_PER_DEG_LAT;
      return {
        lng: pLng,
        lat: pLat,
        blocked: true,
        slid: false,
        wallHeightM: directHit.wallHeightM,
      };
    }

    return {
      lng: curLng,
      lat: curLat,
      blocked: true,
      slid: false,
      wallHeightM: directHit.wallHeightM,
    };
  };

  const findNearestOpenPoint = (
    lng: number,
    lat: number,
    radiusM: number,
    altitudeM = 0
  ): { lng: number; lat: number; moved: boolean } => {
    refresh(true, lng, lat);
    const initial = testCollision(lng, lat, radiusM, altitudeM);
    if (!initial.hit) {
      return { lng, lat, moved: false };
    }

    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const metersPerDegLng = METERS_PER_DEG_LAT * cosLat;

    // First try pushing directly out along computed exit vector
    const pushLng = lng + (initial.pushEastM + initial.normalEast * 2.0) / metersPerDegLng;
    const pushLat = lat + (initial.pushNorthM + initial.normalNorth * 2.0) / METERS_PER_DEG_LAT;
    if (!testCollision(pushLng, pushLat, radiusM, altitudeM).hit) {
      return { lng: pushLng, lat: pushLat, moved: true };
    }

    // Spiral ring search in 12 directions up to 55m away
    const distances = [8, 15, 24, 36, 52];
    for (const d of distances) {
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        const testLng = lng + (Math.sin(ang) * d) / metersPerDegLng;
        const testLat = lat + (Math.cos(ang) * d) / METERS_PER_DEG_LAT;
        if (!testCollision(testLng, testLat, radiusM, altitudeM).hit) {
          return { lng: testLng, lat: testLat, moved: true };
        }
      }
    }

    return { lng, lat, moved: false };
  };

  const getRoofAltitudeAt = (lng: number, lat: number): number => {
    refresh(false, lng, lat);
    let maxRoof = 0;
    for (let i = 0; i < cachedRings.length; i++) {
      const b = cachedRings[i];
      if (lng < b.minLng || lng > b.maxLng || lat < b.minLat || lat > b.maxLat) continue;
      if (pointInRing(lng, lat, b.coords) && b.heightM > maxRoof) {
        maxRoof = b.heightM;
      }
    }
    return maxRoof;
  };

  /**
   * Local Pathfinding / Obstacle Steering bằng cảm biến đa tia phía trước:
   * Khi đi tới điểm đích hoặc Tự dạo gặp tường tòa nhà, tự quét các góc mở quanh góc nhà
   * (ưu tiên góc gần hướng đích nhất và nhất quán với hướng lách hiện tại để không lắc qua lại).
   */
  const computeSmartSteerHeading = (
    curLng: number,
    curLat: number,
    desiredHeadingDeg: number,
    prevHeadingDeg: number,
    radiusM: number,
    altitudeM: number
  ): { headingDeg: number; detouring: boolean } => {
    refresh(false, curLng, curLat);
    if (cachedRings.length === 0) {
      return { headingDeg: desiredHeadingDeg, detouring: false };
    }
    const cosLat = Math.max(0.2, Math.cos((curLat * Math.PI) / 180));
    const metersPerDegLng = METERS_PER_DEG_LAT * cosLat;

    const rayClearScore = (angleDeg: number): number => {
      const rad = (angleDeg * Math.PI) / 180;
      const sinA = Math.sin(rad);
      const cosA = Math.cos(rad);
      // Probe 4 lookahead distances along ray: 5m, 11m, 18m, 26m
      const probes = [5, 11, 18, 26];
      let clearDist = 0;
      for (const distM of probes) {
        const tLng = curLng + (sinA * distM) / metersPerDegLng;
        const tLat = curLat + (cosA * distM) / METERS_PER_DEG_LAT;
        if (testCollision(tLng, tLat, radiusM * 1.05, altitudeM).hit) {
          return clearDist;
        }
        clearDist = distM;
      }
      return clearDist;
    };

    // If straight path toward target is clear at least 11m ahead, go straight!
    const directClear = rayClearScore(desiredHeadingDeg);
    if (directClear >= 11) {
      return { headingDeg: desiredHeadingDeg, detouring: false };
    }

    // Fan search around desired heading: +/-20, 42, 65, 90, 118, 145 deg
    const offsets = [20, -20, 42, -42, 65, -65, 90, -90, 118, -118, 145, -145];
    let bestHeading = desiredHeadingDeg;
    let bestScore = directClear - 10;

    const angleDiff = (a: number, b: number) => {
      let d = ((a - b + 540) % 360) - 180;
      return Math.abs(d);
    };

    for (const off of offsets) {
      const cand = (desiredHeadingDeg + off + 360) % 360;
      const clearM = rayClearScore(cand);
      // Score rewards clear distance, closeness to desired target, and continuity with prev heading
      const targetPenalty = Math.abs(off) * 0.14;
      const continuityPenalty = angleDiff(cand, prevHeadingDeg) * 0.06;
      const score = clearM - targetPenalty - continuityPenalty;
      if (score > bestScore) {
        bestScore = score;
        bestHeading = cand;
      }
    }

    return { headingDeg: bestHeading, detouring: true };
  };

  return {
    refresh,
    testCollision,
    resolveStep,
    findNearestOpenPoint,
    getRoofAltitudeAt,
    computeSmartSteerHeading,
    getCachedCount: () => cachedRings.length,
  };
}
