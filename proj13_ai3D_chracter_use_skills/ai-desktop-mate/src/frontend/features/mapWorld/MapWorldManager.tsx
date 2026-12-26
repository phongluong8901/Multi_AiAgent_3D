import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  Building2,
  Coffee,
  Eye,
  Fuel,
  Gamepad2,
  Globe2,
  Landmark,
  LayoutGrid,
  Link2,
  LocateFixed,
  Map as MapIcon,
  Route,
  Star,
  Unlink2,
  Utensils,
  X,
} from 'lucide-react';
import './mapWorld.css';
import {
  computeBearingDeg,
  DEFAULT_USER_LOCATION,
  detectUserLocation,
  FAMOUS_GAME_ZONES,
  fetchNearbyPoisOverpass,
  fetchOsrmStreetRoute,
  formatDistanceVi,
  formatDurationVi,
  haversineDistanceMeters,
  lerpAngleDeg,
  MAP_ATMOSPHERE_THEMES,
  POI_CATEGORY_META,
  spawnTreasureStarsAround,
  type LngLatPoint,
  type MapAtmosphereTheme,
  type OsrmRouteResult,
  type PoiCategory,
  type PoiItem,
  type TreasureStarItem,
} from './mapData';
import {
  adjustDuckFlightAltitude,
  enterMapInfiltration,
  exitMapInfiltration,
  getMapInfiltrationState,
  isMapArcadeTurboActive,
  onMapInfiltrationChange,
  registerMapDuckGeoSyncCallback,
  resolveMapGeoStepWithWallSlide,
  setDuckMapRouteMotion,
  setDuckMapWasdMotion,
  startMapArcadeMode,
  startMapCheckpointRace,
  stopMapArcadeMode,
  stopMapCheckpointRace,
  toggleMapRollersBoost,
  triggerDuckMapJump,
  triggerDuckMapTreasureCollectFx,
  triggerMapStreetSkill,
  type MapInfiltrationState,
  type MapWindowKind,
} from './mapDuckBridge';
import { MapWindow, type SyncedCameraPayload, type WindowBoxGeometry } from './MapWindow';

export interface MapWorldControllerDeps {
  syncHitboxToRust: (force?: boolean) => void;
  speakMessage: (msg: string) => void;
}

type OpenWindowsMap = Partial<Record<MapWindowKind, WindowBoxGeometry>>;

interface BridgeBus {
  openWindow: (target: MapWindowKind | 'all') => void;
  toggleLauncher: () => void;
  closeAll: () => void;
  searchPoi: (category: PoiCategory) => void;
}

let bus: BridgeBus | null = null;
let reactRoot: Root | null = null;
let savedDeps: MapWorldControllerDeps | null = null;
let pendingAction: (() => void) | null = null;

function createInitialBoxes(): Record<MapWindowKind, WindowBoxGeometry> {
  const vw = Math.max(960, window.innerWidth || 1440);
  const vh = Math.max(640, window.innerHeight || 900);
  const pad = 12;
  const gap = 10;
  const topY = 66;
  const winW = Math.max(350, Math.min(480, Math.floor((vw - pad * 2 - gap) * 0.42)));
  const winH = Math.max(270, Math.min(390, Math.floor((vh - topY - 26 - gap) * 0.5)));
  return {
    // Xếp 3 bản đồ sát nhau thành cụm góc trái trên-dưới + cửa sổ thứ 4 (FPV) ngay góc dưới-phải của cụm
    map2d: { x: pad, y: topY, width: winW, height: winH, zIndex: 42 },
    map3d: { x: pad + winW + gap, y: topY, width: winW, height: winH, zIndex: 43 },
    globe: { x: pad, y: topY + winH + gap, width: winW, height: winH, zIndex: 44 },
    fpv: { x: pad + winW + gap, y: topY + winH + gap, width: winW, height: winH, zIndex: 45 },
  };
}

const MapWorldApp: React.FC<{ deps: MapWorldControllerDeps }> = ({ deps }) => {
  const [launcherVisible, setLauncherVisible] = useState<boolean>(false);
  const [openWindows, setOpenWindows] = useState<OpenWindowsMap>({});
  const [userLocation, setUserLocation] = useState<LngLatPoint>(DEFAULT_USER_LOCATION);
  const [locating, setLocating] = useState<boolean>(false);
  const [infiltration, setInfiltration] = useState<Readonly<MapInfiltrationState>>(() =>
    getMapInfiltrationState()
  );

  // 1. Sync 3 Maps state
  const [syncMaps, setSyncMaps] = useState<boolean>(true);
  const [syncedCamera, setSyncedCamera] = useState<SyncedCameraPayload | null>(null);
  const syncSeqRef = useRef<number>(1);

  // 2. OSRM Real Street Routing state
  const [routeMode, setRouteMode] = useState<boolean>(false);
  const [routeStart, setRouteStart] = useState<LngLatPoint | null>(null);
  const [routeEnd, setRouteEnd] = useState<LngLatPoint | null>(null);
  const [activeRoute, setActiveRoute] = useState<OsrmRouteResult | null>(null);
  const [routeTelemetry, setRouteTelemetry] = useState<{
    remainingM: number;
    etaSec: number;
  } | null>(null);
  const routeRafRef = useRef<number | null>(null);

  // Maximize / Focus window state + 3D Atmosphere lighting
  const [maximizedKind, setMaximizedKind] = useState<MapWindowKind | null>(null);
  const [atmosphere, setAtmosphere] = useState<MapAtmosphereTheme>('cyber_night');
  const savedBoxesBeforeMaxRef = useRef<OpenWindowsMap | null>(null);

  // 3. Nearby POI Search state
  const [pois, setPois] = useState<PoiItem[]>([]);
  const [activePoiCategory, setActivePoiCategory] = useState<PoiCategory | null>(null);
  const [poiLoading, setPoiLoading] = useState<boolean>(false);
  const [poiStatusText, setPoiStatusText] = useState<string | null>(null);

  // 4. WASD Street Driving + Treasure Hunt Mini-game state
  const [treasureActive, setTreasureActive] = useState<boolean>(false);
  const [treasures, setTreasures] = useState<TreasureStarItem[]>([]);
  const treasuresRef = useRef<TreasureStarItem[]>([]);
  treasuresRef.current = treasures;
  const treasureActiveRef = useRef<boolean>(false);
  treasureActiveRef.current = treasureActive;

  const duckGeoRef = useRef<{ lng: number; lat: number }>({
    lng: DEFAULT_USER_LOCATION.lng,
    lat: DEFAULT_USER_LOCATION.lat,
  });
  const [duckGeoState, setDuckGeoState] = useState<{
    lng: number;
    lat: number;
    headingDeg: number;
  } | null>(null);
  const activeZoomRef = useRef<number>(15.8);
  const fpvBearingRef = useRef<number>(0);
  const driveSpeedRef = useRef<number>(0);
  const shiftPressedRef = useRef<boolean>(false);
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const wasdRafRef = useRef<number | null>(null);

  const topZRef = useRef<number>(48);
  const launcherVisibleRef = useRef<boolean>(launcherVisible);
  launcherVisibleRef.current = launcherVisible;
  const openWindowsRef = useRef<OpenWindowsMap>(openWindows);
  openWindowsRef.current = openWindows;
  const userLocationRef = useRef<LngLatPoint>(userLocation);
  userLocationRef.current = userLocation;

  useEffect(() => {
    return onMapInfiltrationChange((next) => {
      setInfiltration(next);
      if (next.duckGeo) {
        duckGeoRef.current = { ...next.duckGeo };
        fpvBearingRef.current = next.duckHeadingDeg;
        setDuckGeoState({
          lng: next.duckGeo.lng,
          lat: next.duckGeo.lat,
          headingDeg: next.duckHeadingDeg,
        });
      } else if (!next.active) {
        setDuckGeoState(null);
      }
      if (next.zoom) {
        activeZoomRef.current = next.zoom;
      }
    });
  }, []);

  const triggerSyncHitbox = useCallback(() => {
    window.setTimeout(() => deps.syncHitboxToRust(true), 25);
  }, [deps]);

  useEffect(() => {
    triggerSyncHitbox();
  }, [launcherVisible, openWindows, maximizedKind, pois, poiStatusText, triggerSyncHitbox]);

  const broadcastCamera = useCallback(
    (
      source: MapWindowKind | 'system',
      lng: number,
      lat: number,
      zoom: number,
      extra?: {
        bearing?: number;
        speedKmh?: number;
        remainingM?: number;
        chase?: boolean;
        forceZoom?: boolean;
      }
    ) => {
      syncSeqRef.current += 1;
      duckGeoRef.current = { lng, lat };
      activeZoomRef.current = zoom;
      if (source === 'system' && getMapInfiltrationState().active) {
        const heading =
          typeof extra?.bearing === 'number' ? extra.bearing : fpvBearingRef.current;
        setDuckGeoState({ lng, lat, headingDeg: heading });
      }
      setSyncedCamera({
        lng,
        lat,
        zoom,
        source,
        seq: syncSeqRef.current,
        bearing: extra?.bearing,
        speedKmh: extra?.speedKmh,
        remainingM: extra?.remainingM,
        chase: extra?.chase,
        forceZoom: extra?.forceZoom,
      });
    },
    []
  );

  const checkTreasureCollision = useCallback((lng: number, lat: number) => {
    if (!treasureActiveRef.current) return;
    const list = treasuresRef.current;
    if (list.length === 0) return;
    let newlyCollected = false;
    let collectedCount = 0;
    const nextList = list.map((item) => {
      if (item.collected) {
        collectedCount += 1;
        return item;
      }
      const dist = haversineDistanceMeters(lng, lat, item.lng, item.lat);
      if (dist <= 48) {
        newlyCollected = true;
        collectedCount += 1;
        return { ...item, collected: true };
      }
      return item;
    });
    if (newlyCollected) {
      treasuresRef.current = nextList;
      setTreasures(nextList);
      triggerDuckMapTreasureCollectFx(collectedCount, nextList.length);
    }
  }, []);

  const stopRoutePlayback = useCallback(() => {
    if (routeRafRef.current !== null) {
      window.cancelAnimationFrame(routeRafRef.current);
      routeRafRef.current = null;
    }
    setDuckMapRouteMotion(false);
  }, []);

  const startRoutePlayback = useCallback(
    (route: OsrmRouteResult) => {
      stopRoutePlayback();
      const coords = route.coordinates;
      if (coords.length < 2) return;

      // Tính độ dài từng đoạn polyline theo mét để Vịt chạy đều tốc độ thực tế
      const segLengths: number[] = [];
      let totalMeters = 0;
      for (let i = 0; i < coords.length - 1; i++) {
        const d = Math.max(
          0.5,
          haversineDistanceMeters(coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1])
        );
        segLengths.push(d);
        totalMeters += d;
      }

      let traveledM = 0;
      let lastTs = performance.now();
      const initHeading = computeBearingDeg(
        coords[0][0],
        coords[0][1],
        coords[1][0],
        coords[1][1]
      );
      duckGeoRef.current = { lng: coords[0][0], lat: coords[0][1] };
      fpvBearingRef.current = initHeading;
      setDuckMapRouteMotion(true, coords[0][0], coords[0][1], initHeading, 0);

      const tick = (now: number) => {
        const dt = Math.min(0.08, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        const inf = getMapInfiltrationState();
        if (!inf.active) {
          stopRoutePlayback();
          return;
        }
        // Tốc độ theo phong cách di chuyển (m/s trên bản đồ)
        const speedMps =
          inf.travelStyle === 'ironman' ? 46 : inf.travelStyle === 'santa' ? 36 : 18;
        traveledM += speedMps * dt;

        if (traveledM >= totalMeters) {
          const endPt = coords[coords.length - 1];
          setDuckMapRouteMotion(true, endPt[0], endPt[1], fpvBearingRef.current, 0);
          setRouteTelemetry(null);
          broadcastCamera('system', endPt[0], endPt[1], activeZoomRef.current, {
            bearing: fpvBearingRef.current,
            speedKmh: 0,
            remainingM: 0,
            chase: true,
          });
          checkTreasureCollision(endPt[0], endPt[1]);
          stopRoutePlayback();
          deps.speakMessage(
            `[OSRM ROUTE] MicroDuck đã đi hết lộ trình ${formatDistanceVi(route.distanceM)} tới điểm B!`
          );
          return;
        }

        let acc = 0;
        let segIdx = 0;
        for (let i = 0; i < segLengths.length; i++) {
          if (acc + segLengths[i] >= traveledM) {
            segIdx = i;
            break;
          }
          acc += segLengths[i];
        }
        const localT = Math.max(0, Math.min(1, (traveledM - acc) / segLengths[segIdx]));
        const p0 = coords[segIdx];
        const p1 = coords[segIdx + 1];
        const curLng = p0[0] + (p1[0] - p0[0]) * localT;
        const curLat = p0[1] + (p1[1] - p0[1]) * localT;
        const targetBearing = computeBearingDeg(p0[0], p0[1], p1[0], p1[1]);
        fpvBearingRef.current = lerpAngleDeg(
          fpvBearingRef.current,
          targetBearing,
          Math.min(1, dt * 7.5)
        );

        const remainM = Math.max(0, totalMeters - traveledM);
        setRouteTelemetry({
          remainingM: remainM,
          etaSec: remainM / Math.max(1, speedMps),
        });
        setDuckMapRouteMotion(true, curLng, curLat, fpvBearingRef.current, speedMps);
        broadcastCamera('system', curLng, curLat, activeZoomRef.current, {
          bearing: fpvBearingRef.current,
          speedKmh: speedMps * 3.6,
          remainingM: remainM,
          chase: true,
        });
        checkTreasureCollision(curLng, curLat);

        routeRafRef.current = window.requestAnimationFrame(tick);
      };

      routeRafRef.current = window.requestAnimationFrame(tick);
    },
    [broadcastCamera, checkTreasureCollision, deps, stopRoutePlayback]
  );

  const launchRouteBetween = useCallback(
    async (
      kind: MapWindowKind,
      from: LngLatPoint,
      to: LngLatPoint,
      bounds: { left: number; top: number; width: number; height: number },
      zoom: number
    ) => {
      stopRoutePlayback();
      setRouteStart(from);
      setRouteEnd(to);
      setRouteMode(false);
      deps.speakMessage('[OSRM ROUTE] Đang tính toán đường phố thực tế cho Vịt...');

      const route = await fetchOsrmStreetRoute(from, to);
      setActiveRoute(route);

      // Tự động bật cửa sổ thứ 4: Góc Nhìn Thứ Nhất (FPV) ngay khi bắt đầu dẫn đường
      const defaults = createInitialBoxes();
      setOpenWindows((prev) => {
        if (prev.fpv) return prev;
        topZRef.current += 1;
        return {
          ...prev,
          fpv: { ...defaults.fpv, zIndex: topZRef.current },
        };
      });

      const inf = getMapInfiltrationState();
      if (!inf.active || inf.windowId !== kind) {
        enterMapInfiltration(kind, bounds, zoom, { lng: from.lng, lat: from.lat });
      }
      const initBearing =
        route.coordinates.length >= 2
          ? computeBearingDeg(
              route.coordinates[0][0],
              route.coordinates[0][1],
              route.coordinates[1][0],
              route.coordinates[1][1]
            )
          : fpvBearingRef.current;
      fpvBearingRef.current = initBearing;
      broadcastCamera('system', from.lng, from.lat, zoom, {
        bearing: initBearing,
        speedKmh: 0,
        remainingM: route.distanceM,
        chase: true,
      });
      deps.speakMessage(
        `[OSRM ROUTE] Lộ trình ${formatDistanceVi(route.distanceM)}${route.fallback ? ' (nội suy)' : ' theo đường phố'}. Đã mở thêm cửa sổ Góc Nhìn Thứ Nhất (FPV)!`
      );
      startRoutePlayback(route);
    },
    [broadcastCamera, deps, startRoutePlayback, stopRoutePlayback]
  );

  const handleRouteMapClick = useCallback(
    (
      kind: MapWindowKind,
      lng: number,
      lat: number,
      bounds: { left: number; top: number; width: number; height: number },
      zoom: number
    ) => {
      if (!routeStart || routeEnd) {
        stopRoutePlayback();
        setActiveRoute(null);
        setRouteEnd(null);
        setRouteStart({ lng, lat, label: `Điểm A (${lat.toFixed(4)}, ${lng.toFixed(4)})` });
        deps.speakMessage('[OSRM ROUTE] Đã chọn Điểm A! Hãy click chọn Điểm B trên bản đồ.');
        return;
      }
      const endPt: LngLatPoint = {
        lng,
        lat,
        label: `Điểm B (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      };
      void launchRouteBetween(kind, routeStart, endPt, bounds, zoom);
    },
    [deps, launchRouteBetween, routeEnd, routeStart, stopRoutePlayback]
  );

  const handleClearRoute = useCallback(() => {
    stopRoutePlayback();
    setRouteMode(false);
    setRouteStart(null);
    setRouteEnd(null);
    setActiveRoute(null);
    setRouteTelemetry(null);
  }, [stopRoutePlayback]);

  const handleRouteToPoi = useCallback(
    (
      kind: MapWindowKind,
      poi: PoiItem,
      bounds: { left: number; top: number; width: number; height: number },
      zoom: number
    ) => {
      const origin: LngLatPoint = {
        lng: duckGeoRef.current.lng || userLocationRef.current.lng,
        lat: duckGeoRef.current.lat || userLocationRef.current.lat,
        label: 'Vị trí Vịt',
      };
      const target: LngLatPoint = {
        lng: poi.lng,
        lat: poi.lat,
        label: poi.name,
      };
      void launchRouteBetween(kind, origin, target, bounds, zoom);
    },
    [launchRouteBetween]
  );

  const handleSearchPoi = useCallback(
    async (category: PoiCategory) => {
      setPoiLoading(true);
      setActivePoiCategory(category);
      const inf = getMapInfiltrationState();
      const basePt = inf.active && inf.duckGeo ? inf.duckGeo : userLocationRef.current;
      const originLng = basePt?.lng || DEFAULT_USER_LOCATION.lng;
      const originLat = basePt?.lat || DEFAULT_USER_LOCATION.lat;
      const meta = POI_CATEGORY_META[category];
      setPoiStatusText(`Đang quét ${meta.label} quanh đây...`);
      deps.speakMessage(`[POI OSM] Đang quét ${meta.label} quanh khu vực hiện tại...`);

      const results = await fetchNearbyPoisOverpass(originLng, originLat, category, 3500);
      setPois(results);
      setPoiLoading(false);

      if (results.length === 0) {
        setPoiStatusText(`Không tìm thấy ${meta.label} trong 3.5 km`);
        deps.speakMessage(`[POI OSM] Không tìm thấy ${meta.label} trong bán kính 3.5 km.`);
      } else {
        const nearest = results[0];
        setPoiStatusText(`Tìm thấy ${results.length} ${meta.label}`);
        const fitZoom =
          nearest.distanceM <= 450
            ? 15.0
            : nearest.distanceM <= 1200
              ? 14.2
              : nearest.distanceM <= 2500
                ? 13.5
                : 12.8;
        broadcastCamera('system', originLng, originLat, fitZoom, {
          forceZoom: true,
          chase: false,
        });
        deps.speakMessage(
          `[POI OSM] Tìm thấy ${results.length} ${meta.label}! Gần nhất: ${nearest.name} (${formatDistanceVi(nearest.distanceM)}). Click vào ghim để dẫn Vịt tới!`
        );
      }
    },
    [broadcastCamera, deps]
  );

  const handleToggleTreasureHunt = useCallback(
    (
      kind: MapWindowKind,
      center: { lng: number; lat: number },
      bounds: { left: number; top: number; width: number; height: number },
      zoom: number
    ) => {
      if (treasureActiveRef.current) {
        setTreasureActive(false);
        setTreasures([]);
        deps.speakMessage('[MINI-GAME] Đã tắt chế độ Săn Sao Kho Báu.');
        return;
      }
      const stars = spawnTreasureStarsAround(center.lng, center.lat, 8);
      setTreasures(stars);
      setTreasureActive(true);
      duckGeoRef.current = { lng: center.lng, lat: center.lat };
      const inf = getMapInfiltrationState();
      if (!inf.active || inf.windowId !== kind) {
        enterMapInfiltration(kind, bounds, zoom, center);
      }
      deps.speakMessage(
        '[MINI-GAME] Đã rải 8 ngôi sao kho báu quanh phố! Dùng phím WASD hoặc Mũi tên để lái Vịt đi nhặt sao!'
      );
    },
    [deps]
  );

  const handleToggleArcadeMode = useCallback(
    (
      kind: MapWindowKind,
      mode: 'treasure' | 'escape',
      center: { lng: number; lat: number },
      bounds: { left: number; top: number; width: number; height: number },
      zoom: number
    ) => {
      const inf = getMapInfiltrationState();
      if (inf.arcade.active && inf.arcade.mode === mode) {
        stopMapArcadeMode();
        deps.speakMessage('[ARCADE] Đã dừng chế độ chơi phố.');
        return;
      }
      setTreasureActive(false);
      setTreasures([]);
      const startGeo = inf.active && inf.duckGeo ? inf.duckGeo : center;
      if (!inf.active || inf.windowId !== kind) {
        enterMapInfiltration(kind, bounds, Math.max(zoom, 16.9), startGeo);
      }
      startMapArcadeMode(mode, startGeo.lng, startGeo.lat);
      window.dispatchEvent(new CustomEvent('duck-map-focus-camera'));
    },
    [deps]
  );

  const handleToggleCheckpointRace = useCallback(
    async (
      kind: MapWindowKind,
      center: { lng: number; lat: number },
      bounds: { left: number; top: number; width: number; height: number },
      zoom: number
    ) => {
      const inf = getMapInfiltrationState();
      if (inf.race.active || inf.race.finished) {
        stopMapCheckpointRace();
        setActiveRoute(null);
        deps.speakMessage('[CHECKPOINT RACE] Đã dừng đường đua Checkpoint.');
        return;
      }

      const startGeo = inf.active && inf.duckGeo ? inf.duckGeo : center;
      if (!inf.active || inf.windowId !== kind) {
        enterMapInfiltration(kind, bounds, Math.max(zoom, 16.8), startGeo);
      }

      deps.speakMessage('[CHECKPOINT RACE] Đang tạo lộ trình đua 7 cổng trên đường phố thật...');
      const cosLat = Math.max(0.2, Math.cos((startGeo.lat * Math.PI) / 180));
      const ang1 = Math.random() * Math.PI * 2;
      const dist1 = 360;
      const midPt: LngLatPoint = {
        lng: startGeo.lng + (Math.sin(ang1) * dist1) / (111320 * cosLat),
        lat: startGeo.lat + (Math.cos(ang1) * dist1) / 111320,
        label: 'Cổng giữa',
      };
      const ang2 = ang1 + 1.15;
      const dist2 = 420;
      const endPt: LngLatPoint = {
        lng: startGeo.lng + (Math.sin(ang2) * dist2) / (111320 * cosLat),
        lat: startGeo.lat + (Math.cos(ang2) * dist2) / 111320,
        label: 'Đích Checkpoint',
      };

      const segA = await fetchOsrmStreetRoute(
        { lng: startGeo.lng, lat: startGeo.lat, label: 'Xuất phát' },
        midPt
      );
      const segB = await fetchOsrmStreetRoute(midPt, endPt);
      const mergedCoords = [...segA.coordinates, ...segB.coordinates.slice(1)];
      const totalDistM = segA.distanceM + segB.distanceM;

      setActiveRoute({
        from: { lng: startGeo.lng, lat: startGeo.lat, label: 'Xuất phát' },
        to: endPt,
        coordinates: mergedCoords,
        distanceM: totalDistM,
        durationSec: segA.durationSec + segB.durationSec,
        fallback: segA.fallback && segB.fallback,
      });

      // Lấy 7 cổng phân bố đều dọc đường phố OSRM (bỏ điểm sát chân xuất phát)
      const gateCount = 7;
      const gates: Array<{ lng: number; lat: number }> = [];
      if (mergedCoords.length >= gateCount + 2) {
        for (let i = 1; i <= gateCount; i++) {
          const idx = Math.min(
            mergedCoords.length - 1,
            Math.round((i / gateCount) * (mergedCoords.length - 1))
          );
          gates.push({ lng: mergedCoords[idx][0], lat: mergedCoords[idx][1] });
        }
      } else {
        for (let i = 1; i <= gateCount; i++) {
          const a = ang1 + (i / gateCount) * Math.PI * 1.4;
          const r = 75 + i * 38;
          gates.push({
            lng: startGeo.lng + (Math.sin(a) * r) / (111320 * cosLat),
            lat: startGeo.lat + (Math.cos(a) * r) / 111320,
          });
        }
      }

      const areaKey = `${startGeo.lat.toFixed(2)}_${startGeo.lng.toFixed(2)}`;
      startMapCheckpointRace(gates, areaKey, totalDistM);
      window.dispatchEvent(new CustomEvent('duck-map-focus-camera'));
      deps.speakMessage(
        `[CHECKPOINT RACE] BẮT ĐẦU! Chạy xuyên ${gates.length} cổng phát sáng (${formatDistanceVi(totalDistM)}) — giữ Shift hoặc bật Patin (R) để bứt tốc!`
      );
    },
    [deps]
  );

  // Đồng bộ vị trí khi user click điểm bất kỳ hoặc Vịt tự dạo trong Map
  useEffect(() => {
    registerMapDuckGeoSyncCallback((lng, lat, headingDeg, speedMps) => {
      fpvBearingRef.current = headingDeg;
      broadcastCamera('system', lng, lat, activeZoomRef.current, {
        bearing: headingDeg,
        speedKmh: speedMps * 3.6,
        chase: false,
      });
      checkTreasureCollision(lng, lat);
    });
    return () => registerMapDuckGeoSyncCallback(null);
  }, [broadcastCamera, checkTreasureCollision]);

  // Vòng lặp lái Vịt mượt theo góc nhìn 3D (W/S tiến-lùi, A/D rẽ) hoặc 8 hướng trên 2D + quán tính
  useEffect(() => {
    const DRIVE_KEYS = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyE',
      'KeyC',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
    ]);

    const stopWasdLoop = () => {
      if (wasdRafRef.current !== null) {
        window.cancelAnimationFrame(wasdRafRef.current);
        wasdRafRef.current = null;
      }
      driveSpeedRef.current = 0;
      setDuckMapWasdMotion(false);
    };

    let lastTs = performance.now();
    const stepWasd = (now: number) => {
      const inf = getMapInfiltrationState();
      const keys = pressedKeysRef.current;
      if (!inf.active) {
        stopWasdLoop();
        return;
      }
      const dt = Math.min(0.06, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      let steer = 0;
      let throttle = 0;
      let climbDir: -1 | 0 | 1 = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) throttle += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) throttle -= 1;
      if (keys.has('KeyE')) climbDir = 1;
      if (keys.has('KeyC')) climbDir = -1;
      if (climbDir !== 0) {
        adjustDuckFlightAltitude(climbDir, dt);
      }

      const zoom = activeZoomRef.current || 16.8;
      const rollerBoost =
        inf.travelStyle === 'walk' && inf.rollersActive ? 1.48 : 1.0;
      const arcadeTurbo = isMapArcadeTurboActive() ? 1.42 : 1.0;
      const shiftBoost = shiftPressedRef.current ? 1.75 : 1.0;
      // Tốc độ chuẩn tỷ lệ bước chân ONNX (~13.5 m/s đi bộ, ~23.5 m/s chạy nước rút, ~31 m/s Patin) -> chân bám đường, không trượt băng!
      const baseMps =
        (inf.travelStyle === 'ironman' ? 48 : inf.travelStyle === 'santa' ? 36 : 13.5) *
        rollerBoost *
        arcadeTurbo *
        shiftBoost;
      const zoomBoost = Math.max(0.75, Math.min(8, Math.pow(2, 16.6 - zoom)));
      const maxSpeedMps = baseMps * zoomBoost;

      const cur = inf.duckGeo || duckGeoRef.current;
      // Mặc định dùng Camera-Relative WASD (W đi thẳng theo màn hình, A/D trái/phải trực quan);
      // chỉ dùng Tank-Steer khi user chủ động bật 'Lái 3D' hoặc đang ở cửa sổ FPV.
      const isSteer3DMode = inf.controlMode === 'steer' || inf.windowId === 'fpv';

      if (isSteer3DMode) {
        // Chế độ 3D chuẩn game: A/D rẽ trái-phải theo hướng mũi Vịt, W/S tiến-lùi
        const turnRate = inf.travelStyle === 'ironman' ? 128 : 112;
        if (steer !== 0) {
          fpvBearingRef.current = (fpvBearingRef.current + steer * turnRate * dt + 360) % 360;
        }
        const targetSpeed =
          throttle > 0 ? maxSpeedMps : throttle < 0 ? -maxSpeedMps * 0.62 : 0;
        const accelRate = targetSpeed === 0 ? 10.5 : 7.5;
        driveSpeedRef.current +=
          (targetSpeed - driveSpeedRef.current) * Math.min(1, dt * accelRate);

        if (keys.size === 0 && Math.abs(driveSpeedRef.current) < 0.35) {
          stopWasdLoop();
          return;
        }

        const stepM = driveSpeedRef.current * dt;
        const rad = (fpvBearingRef.current * Math.PI) / 180;
        const cosLat = Math.max(0.2, Math.cos((cur.lat * Math.PI) / 180));
        const candLat = Math.max(-84, Math.min(84, cur.lat + (Math.cos(rad) * stepM) / 111320));
        const candLng =
          ((cur.lng + (Math.sin(rad) * stepM) / (111320 * cosLat) + 180) % 360) - 180;
        const stepped = resolveMapGeoStepWithWallSlide(cur.lng, cur.lat, candLng, candLat);
        const nextLat = stepped.lat;
        const nextLng = stepped.lng;
        if (stepped.blocked) {
          driveSpeedRef.current *= 0.2;
        }
        const effectiveSpeed = stepped.blocked ? 0 : driveSpeedRef.current;

        setDuckMapWasdMotion(
          true,
          nextLng,
          nextLat,
          fpvBearingRef.current,
          effectiveSpeed,
          steer,
          shiftPressedRef.current
        );
        broadcastCamera('system', nextLng, nextLat, zoom, {
          bearing: fpvBearingRef.current,
          speedKmh: Math.abs(effectiveSpeed) * 3.6,
          chase: true,
        });
        checkTreasureCollision(nextLng, nextLat);
      } else {
        // Chế độ 2D / Globe: WASD đi đúng 8 hướng trên màn hình (bù trừ cameraBearing)
        let sx = steer;
        let sy = throttle;
        const hasInput = sx !== 0 || sy !== 0;
        const targetSpeed = hasInput ? maxSpeedMps : 0;
        driveSpeedRef.current +=
          (targetSpeed - driveSpeedRef.current) * Math.min(1, dt * (hasInput ? 8.5 : 11));

        if (!hasInput && Math.abs(driveSpeedRef.current) < 0.35) {
          stopWasdLoop();
          return;
        }

        let computedSteer = 0;
        if (hasInput) {
          const len = Math.hypot(sx, sy);
          sx /= len;
          sy /= len;
          const camRad = (inf.cameraBearing * Math.PI) / 180;
          const east = sx * Math.cos(camRad) + sy * Math.sin(camRad);
          const north = sy * Math.cos(camRad) - sx * Math.sin(camRad);
          const targetBearing = ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
          const prevBearing = fpvBearingRef.current;
          const rawDelta = ((targetBearing - prevBearing + 540) % 360) - 180;
          computedSteer = Math.max(-1, Math.min(1, rawDelta / 38));
          fpvBearingRef.current = lerpAngleDeg(
            prevBearing,
            targetBearing,
            Math.min(1, dt * 11)
          );
        }

        const stepM = driveSpeedRef.current * dt;
        const rad = (fpvBearingRef.current * Math.PI) / 180;
        const cosLat = Math.max(0.2, Math.cos((cur.lat * Math.PI) / 180));
        const candLat = Math.max(-84, Math.min(84, cur.lat + (Math.cos(rad) * stepM) / 111320));
        const candLng =
          ((cur.lng + (Math.sin(rad) * stepM) / (111320 * cosLat) + 180) % 360) - 180;
        const stepped = resolveMapGeoStepWithWallSlide(cur.lng, cur.lat, candLng, candLat);
        const nextLat = stepped.lat;
        const nextLng = stepped.lng;
        if (stepped.blocked) {
          driveSpeedRef.current *= 0.2;
        }
        const effectiveSpeed = stepped.blocked ? 0 : driveSpeedRef.current;

        setDuckMapWasdMotion(
          true,
          nextLng,
          nextLat,
          fpvBearingRef.current,
          effectiveSpeed,
          computedSteer,
          shiftPressedRef.current || isMapArcadeTurboActive()
        );
        broadcastCamera('system', nextLng, nextLat, zoom, {
          bearing: fpvBearingRef.current,
          speedKmh: Math.abs(effectiveSpeed) * 3.6,
          chase: inf.windowId === 'map3d',
        });
        checkTreasureCollision(nextLng, nextLat);
      }

      wasdRafRef.current = window.requestAnimationFrame(stepWasd);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') {
        shiftPressedRef.current = true;
        return;
      }
      const inf = getMapInfiltrationState();
      if (!inf.active) return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable)
      ) {
        return;
      }
      if (ev.code === 'Space') {
        ev.preventDefault();
        triggerDuckMapJump();
        return;
      }
      if (ev.code === 'KeyQ') {
        ev.preventDefault();
        triggerMapStreetSkill();
        return;
      }
      if (ev.code === 'KeyR') {
        ev.preventDefault();
        void toggleMapRollersBoost();
        return;
      }
      if (ev.code === 'KeyF') {
        ev.preventDefault();
        window.dispatchEvent(new CustomEvent('duck-map-focus-camera'));
        return;
      }
      if (ev.code === 'BracketLeft' || ev.code === 'BracketRight') {
        ev.preventDefault();
        window.dispatchEvent(
          new CustomEvent('duck-map-rotate-camera', {
            detail: { deltaDeg: ev.code === 'BracketLeft' ? -45 : 45 },
          })
        );
        return;
      }
      if (!DRIVE_KEYS.has(ev.code)) return;
      ev.preventDefault();
      if (routeRafRef.current !== null) {
        stopRoutePlayback();
      }
      pressedKeysRef.current.add(ev.code);
      if (wasdRafRef.current === null) {
        lastTs = performance.now();
        wasdRafRef.current = window.requestAnimationFrame(stepWasd);
      }
    };

    const onKeyUp = (ev: KeyboardEvent) => {
      if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') {
        shiftPressedRef.current = false;
        return;
      }
      if (!DRIVE_KEYS.has(ev.code)) return;
      pressedKeysRef.current.delete(ev.code);
    };

    const onBlur = () => {
      pressedKeysRef.current.clear();
      shiftPressedRef.current = false;
      stopWasdLoop();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      stopWasdLoop();
    };
  }, [broadcastCamera, checkTreasureCollision, stopRoutePlayback]);

  useEffect(() => {
    return () => {
      stopRoutePlayback();
    };
  }, [stopRoutePlayback]);

  const runRelocate = useCallback(async () => {
    setLocating(true);
    const detected = await detectUserLocation();
    setUserLocation(detected);
    duckGeoRef.current = { lng: detected.lng, lat: detected.lat };
    setLocating(false);
    deps.speakMessage(
      `[MAP WORLD] Vị trí của bạn: ${detected.label || `${detected.lat.toFixed(4)}, ${detected.lng.toFixed(4)}`}`
    );
  }, [deps]);

  const didInitLocateRef = useRef(false);
  useEffect(() => {
    const anyOpen = Object.keys(openWindows).length > 0;
    if (anyOpen && !didInitLocateRef.current) {
      didInitLocateRef.current = true;
      void runRelocate();
    }
  }, [openWindows, runRelocate]);

  const handleOpenTarget = useCallback((target: MapWindowKind | 'all') => {
    const defaults = createInitialBoxes();
    setMaximizedKind(null);
    savedBoxesBeforeMaxRef.current = null;
    setLauncherVisible(true);
    setOpenWindows((prev) => {
      if (target === 'all') {
        topZRef.current += 3;
        return {
          map2d: { ...defaults.map2d, zIndex: topZRef.current - 2 },
          map3d: { ...defaults.map3d, zIndex: topZRef.current - 1 },
          globe: { ...defaults.globe, zIndex: topZRef.current },
        };
      }
      if (prev[target]) {
        topZRef.current += 1;
        return {
          ...prev,
          [target]: { ...prev[target]!, zIndex: topZRef.current },
        };
      }
      topZRef.current += 1;
      return {
        ...prev,
        [target]: { ...defaults[target], zIndex: topZRef.current },
      };
    });
  }, []);

  const handleStartGameArena = useCallback(() => {
    const vw = Math.max(980, window.innerWidth || 1440);
    const vh = Math.max(660, window.innerHeight || 900);
    const pad = 12;
    const gap = 10;
    const topY = 74;
    const mainW = Math.max(460, Math.min(720, Math.floor((vw - pad * 2 - gap) * 0.54)));
    const mainH = Math.max(420, Math.min(740, vh - topY - 24));
    const sideW = Math.max(280, Math.min(390, Math.floor((vw - pad * 2 - gap - mainW) * 0.62)));
    const sideH = Math.floor((mainH - gap) * 0.5);

    setMaximizedKind(null);
    savedBoxesBeforeMaxRef.current = null;
    setLauncherVisible(true);
    topZRef.current += 3;

    const map3dBox: WindowBoxGeometry = {
      x: pad,
      y: topY,
      width: mainW,
      height: mainH,
      zIndex: topZRef.current - 2,
    };
    const nextWindows: OpenWindowsMap = {
      map3d: map3dBox,
      map2d: { x: pad + mainW + gap, y: topY, width: sideW, height: sideH, zIndex: topZRef.current - 1 },
      fpv: {
        x: pad + mainW + gap,
        y: topY + sideH + gap,
        width: sideW,
        height: mainH - sideH - gap,
        zIndex: topZRef.current,
      },
    };
    setOpenWindows(nextWindows);

    window.setTimeout(() => {
      const origin = duckGeoRef.current || userLocationRef.current;
      enterMapInfiltration(
        'map3d',
        {
          left: map3dBox.x,
          top: map3dBox.y + 38,
          width: map3dBox.width,
          height: Math.max(200, map3dBox.height - 38),
        },
        16.4,
        { lng: origin.lng, lat: origin.lat }
      );
      broadcastCamera('system', origin.lng, origin.lat, 16.4, {
        forceZoom: true,
        chase: true,
      });
    }, 90);
  }, [broadcastCamera]);

  const handleToggleMaximize = useCallback((kind: MapWindowKind) => {
    setMaximizedKind((prevMax) => {
      if (prevMax === kind) {
        if (savedBoxesBeforeMaxRef.current) {
          setOpenWindows(savedBoxesBeforeMaxRef.current);
          savedBoxesBeforeMaxRef.current = null;
        }
        return null;
      }
      const vw = Math.max(960, window.innerWidth || 1440);
      const vh = Math.max(640, window.innerHeight || 900);
      setOpenWindows((prev) => {
        if (!savedBoxesBeforeMaxRef.current) {
          savedBoxesBeforeMaxRef.current = { ...prev };
        }
        const cur = prev[kind];
        if (!cur) return prev;
        topZRef.current += 1;
        return {
          ...prev,
          [kind]: {
            x: 16,
            y: 74,
            width: Math.max(520, Math.floor(vw * 0.72)),
            height: Math.max(400, vh - 96),
            zIndex: topZRef.current,
          },
        };
      });
      return kind;
    });
  }, []);

  const handleToggleWindow = useCallback((kind: MapWindowKind) => {
    const defaults = createInitialBoxes();
    setOpenWindows((prev) => {
      if (prev[kind]) {
        const next = { ...prev };
        delete next[kind];
        if (getMapInfiltrationState().windowId === kind) {
          exitMapInfiltration(false);
        }
        return next;
      }
      topZRef.current += 1;
      return {
        ...prev,
        [kind]: { ...defaults[kind], zIndex: topZRef.current },
      };
    });
  }, []);

  const handleFocus = useCallback((kind: MapWindowKind) => {
    topZRef.current += 1;
    setOpenWindows((prev) => {
      const cur = prev[kind];
      if (!cur) return prev;
      return {
        ...prev,
        [kind]: { ...cur, zIndex: topZRef.current },
      };
    });
  }, []);

  const handleBoxChange = useCallback((kind: MapWindowKind, next: WindowBoxGeometry) => {
    setOpenWindows((prev) => ({
      ...prev,
      [kind]: next,
    }));
  }, []);

  const handleCloseWindow = useCallback((kind: MapWindowKind) => {
    setOpenWindows((prev) => {
      const next = { ...prev };
      delete next[kind];
      return next;
    });
  }, []);

  const handleCloseAll = useCallback(() => {
    stopRoutePlayback();
    exitMapInfiltration(false);
    setOpenWindows({});
    setLauncherVisible(false);
  }, [stopRoutePlayback]);

  useEffect(() => {
    bus = {
      openWindow: handleOpenTarget,
      toggleLauncher: () => {
        if (!launcherVisibleRef.current) {
          if (Object.keys(openWindowsRef.current).length === 0) {
            handleOpenTarget('all');
          } else {
            setLauncherVisible(true);
          }
        } else {
          setLauncherVisible(false);
        }
      },
      closeAll: handleCloseAll,
      searchPoi: (category: PoiCategory) => {
        if (Object.keys(openWindowsRef.current).length === 0) {
          handleOpenTarget('all');
        }
        void handleSearchPoi(category);
      },
    };
    if (pendingAction) {
      const act = pendingAction;
      pendingAction = null;
      act();
    }
    return () => {
      bus = null;
    };
  }, [handleOpenTarget, handleCloseAll, handleSearchPoi, openWindows]);

  useEffect(() => {
    const isAny = launcherVisible || Object.keys(openWindows).length > 0;
    document.getElementById('dock-btn-map')?.classList.toggle('active', isAny);
  }, [launcherVisible, openWindows]);

  const kinds: MapWindowKind[] = ['map2d', 'map3d', 'globe', 'fpv'];

  return (
    <>
      {launcherVisible && (
        <div id="map-world-launcher">
          <div className="map-launcher-row">
            <button
              type="button"
              className={`map-launch-btn ${openWindows.map2d ? 'active' : ''}`}
              onClick={() => handleToggleWindow('map2d')}
            >
              <MapIcon size={13} />
              <span>Map 2D</span>
            </button>
            <button
              type="button"
              className={`map-launch-btn ${openWindows.map3d ? 'active' : ''}`}
              onClick={() => handleToggleWindow('map3d')}
            >
              <Building2 size={13} />
              <span>Map 3D</span>
            </button>
            <button
              type="button"
              className={`map-launch-btn ${openWindows.globe ? 'active' : ''}`}
              onClick={() => handleToggleWindow('globe')}
            >
              <Globe2 size={13} />
              <span>Globe 3D</span>
            </button>
            <button
              type="button"
              className={`map-launch-btn ${openWindows.fpv ? 'active' : ''}`}
              title="Mở/Đóng cửa sổ thứ 4: Góc nhìn thứ nhất di chuyển trên phố"
              onClick={() => handleToggleWindow('fpv')}
            >
              <Eye size={13} />
              <span>Góc nhìn 1</span>
            </button>
            <button
              type="button"
              className="map-launch-btn arena"
              title="Mở bố cục Chế độ Game (Map 3D lớn + Radar Mini-map + Góc nhìn 1) và đưa Vịt vào phố"
              onClick={handleStartGameArena}
            >
              <Gamepad2 size={13} />
              <span>Chế độ Game 3D</span>
            </button>
            <button
              type="button"
              className="map-launch-btn primary"
              onClick={() => handleOpenTarget('all')}
            >
              <LayoutGrid size={13} />
              <span>Xếp 3 Góc</span>
            </button>
            <button
              type="button"
              className={`map-launch-btn ${syncMaps ? 'active' : ''}`}
              title="Bật để 3 bản đồ tự động bám tọa độ theo nhau"
              onClick={() => {
                setSyncMaps((v) => {
                  const next = !v;
                  deps.speakMessage(
                    next
                      ? '[MAP SYNC] Đã bật Liên kết 3 Map (kéo 1 bản đồ, 2 bản đồ còn lại tự theo).'
                      : '[MAP SYNC] Đã tắt Liên kết 3 Map (xem 3 khu vực độc lập).'
                  );
                  return next;
                });
              }}
            >
              {syncMaps ? <Link2 size={13} /> : <Unlink2 size={13} />}
              <span>{syncMaps ? 'Liên kết 3 Map' : 'Độc lập'}</span>
            </button>
            <button
              type="button"
              className={`map-launch-btn ${routeMode || activeRoute ? 'active' : ''}`}
              title="Click Điểm A -> Điểm B trên bản đồ để Vịt chạy theo trục đường thực tế"
              onClick={() => {
                if (activeRoute) {
                  handleClearRoute();
                } else {
                  setRouteMode((v) => !v);
                }
              }}
            >
              <Route size={13} />
              <span>{activeRoute ? 'Hủy Đường' : routeMode ? 'Chọn A -> B...' : 'Dẫn Đường'}</span>
            </button>
            <button
              type="button"
              className={`map-launch-btn ${treasureActive ? 'active' : ''}`}
              title="Rải 8 ngôi sao kho báu quanh phố để lái Vịt WASD nhặt điểm"
              onClick={() => {
                const targetKind: MapWindowKind = openWindows.map3d
                  ? 'map3d'
                  : openWindows.map2d
                    ? 'map2d'
                    : 'globe';
                const targetBox = openWindows[targetKind];
                if (!targetBox) {
                  handleOpenTarget('all');
                  return;
                }
                handleToggleTreasureHunt(
                  targetKind,
                  duckGeoRef.current,
                  {
                    left: targetBox.x,
                    top: targetBox.y + 38,
                    width: targetBox.width,
                    height: Math.max(200, targetBox.height - 38),
                  },
                  activeZoomRef.current
                );
              }}
            >
              <Star size={13} />
              <span>
                {treasureActive
                  ? `Sao ${treasures.filter((t) => t.collected).length}/${treasures.length}`
                  : 'Săn Sao'}
              </span>
            </button>
            <button
              type="button"
              className="map-launch-btn"
              onClick={() => void runRelocate()}
              disabled={locating}
            >
              <LocateFixed size={13} />
              <span>{locating ? 'Đang định vị...' : 'Định Vị'}</span>
            </button>
            <button
              type="button"
              className="map-launch-btn"
              title="Đóng toàn bộ bản đồ"
              onClick={handleCloseAll}
            >
              <X size={13} />
            </button>
          </div>

          {/* Hàng tìm nhanh POI quanh đây (Overpass / OSM) */}
          <div className="map-launcher-poi-row">
            <span className="map-poi-label">Quanh đây:</span>
            <button
              type="button"
              className={`map-poi-chip ${activePoiCategory === 'cafe' ? 'active' : ''}`}
              disabled={poiLoading}
              onClick={() => void handleSearchPoi('cafe')}
            >
              <Coffee size={11} />
              <span>Cafe</span>
            </button>
            <button
              type="button"
              className={`map-poi-chip ${activePoiCategory === 'restaurant' ? 'active' : ''}`}
              disabled={poiLoading}
              onClick={() => void handleSearchPoi('restaurant')}
            >
              <Utensils size={11} />
              <span>Quán ăn</span>
            </button>
            <button
              type="button"
              className={`map-poi-chip ${activePoiCategory === 'fuel' ? 'active' : ''}`}
              disabled={poiLoading}
              onClick={() => void handleSearchPoi('fuel')}
            >
              <Fuel size={11} />
              <span>Cây xăng</span>
            </button>
            <button
              type="button"
              className={`map-poi-chip ${activePoiCategory === 'atm' ? 'active' : ''}`}
              disabled={poiLoading}
              onClick={() => void handleSearchPoi('atm')}
            >
              <Landmark size={11} />
              <span>ATM</span>
            </button>
            {(pois.length > 0 || poiStatusText) && (
              <button
                type="button"
                className="map-poi-chip clear"
                onClick={() => {
                  setPois([]);
                  setActivePoiCategory(null);
                  setPoiStatusText(null);
                }}
              >
                <X size={10} />
                <span>Xóa ({pois.length})</span>
              </button>
            )}
            <select
              className="map-cmd-select"
              title="Dịch chuyển nhanh Vịt tới khu vực 3D nổi tiếng"
              defaultValue=""
              onChange={(ev) => {
                const zone = FAMOUS_GAME_ZONES.find((z) => z.id === ev.target.value);
                if (!zone) return;
                ev.target.value = '';
                duckGeoRef.current = { lng: zone.lng, lat: zone.lat };
                setDuckMapWasdMotion(
                  getMapInfiltrationState().active,
                  zone.lng,
                  zone.lat,
                  fpvBearingRef.current,
                  0,
                  0,
                  false
                );
                broadcastCamera('system', zone.lng, zone.lat, zone.zoom, {
                  forceZoom: true,
                  chase: false,
                });
                deps.speakMessage(`[TELEPORT] Đã dịch chuyển tới ${zone.label}!`);
              }}
            >
              <option value="" disabled>
                Dịch chuyển 3D...
              </option>
              {FAMOUS_GAME_ZONES.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.label}
                </option>
              ))}
            </select>
            <select
              className="map-cmd-select"
              title="Đổi ánh sáng bầu trời & màu tòa nhà 3D"
              value={atmosphere}
              onChange={(ev) => setAtmosphere(ev.target.value as MapAtmosphereTheme)}
            >
              {(Object.keys(MAP_ATMOSPHERE_THEMES) as MapAtmosphereTheme[]).map((themeKey) => (
                <option key={themeKey} value={themeKey}>
                  {MAP_ATMOSPHERE_THEMES[themeKey].label}
                </option>
              ))}
            </select>
            {routeTelemetry && (
              <span className="map-poi-status" style={{ color: '#34d399' }}>
                Còn {formatDistanceVi(routeTelemetry.remainingM)} ({formatDurationVi(routeTelemetry.etaSec)})
              </span>
            )}
          </div>

          {(poiLoading || pois.length > 0 || poiStatusText) && (
            <div className="map-launcher-poi-results">
              {poiStatusText && <span className="map-poi-status">{poiStatusText}</span>}
              {pois.slice(0, 5).map((poi) => (
                <span key={poi.id} className="map-poi-result-chip">
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      broadcastCamera('system', poi.lng, poi.lat, 16.0, {
                        forceZoom: true,
                        chase: false,
                      });
                    }}
                  >
                    {poi.name} ({formatDistanceVi(poi.distanceM)})
                  </span>
                  <button
                    type="button"
                    className="map-poi-result-route"
                    title={`Dẫn Vịt tới ${poi.name}`}
                    onClick={() => {
                      const targetKind: MapWindowKind = openWindows.map3d
                        ? 'map3d'
                        : openWindows.map2d
                          ? 'map2d'
                          : 'globe';
                      const targetBox = openWindows[targetKind];
                      if (!targetBox) {
                        handleOpenTarget('all');
                        return;
                      }
                      handleRouteToPoi(
                        targetKind,
                        poi,
                        {
                          left: targetBox.x,
                          top: targetBox.y + 38,
                          width: targetBox.width,
                          height: Math.max(200, targetBox.height - 38),
                        },
                        16.0
                      );
                    }}
                  >
                    <Route size={10} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {kinds.map((k) => {
        const box = openWindows[k];
        if (!box) return null;
        return (
          <MapWindow
            key={k}
            kind={k}
            box={box}
            isMaximized={maximizedKind === k}
            atmosphere={atmosphere}
            userLocation={userLocation}
            duckGeo={duckGeoState}
            infiltration={infiltration}
            syncMaps={syncMaps}
            syncedCamera={syncedCamera}
            routeMode={routeMode}
            routeStart={routeStart}
            routeEnd={routeEnd}
            activeRoute={activeRoute}
            pois={pois}
            treasures={treasures}
            treasureActive={treasureActive}
            onFocus={handleFocus}
            onToggleMaximize={handleToggleMaximize}
            onBoxChange={handleBoxChange}
            onClose={handleCloseWindow}
            onLocationChange={(loc) => {
              setUserLocation(loc);
              duckGeoRef.current = { lng: loc.lng, lat: loc.lat };
              deps.speakMessage(
                `[MAP WORLD] Đã cập nhật vị trí: ${loc.label || `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`}`
              );
            }}
            onRequestRelocate={() => void runRelocate()}
            onBoundsHitboxSync={triggerSyncHitbox}
            onToggleSyncMaps={() => setSyncMaps((v) => !v)}
            onCameraBroadcast={(source, lng, lat, zoom) => {
              broadcastCamera(source, lng, lat, zoom);
            }}
            onToggleRouteMode={() => {
              if (activeRoute) {
                handleClearRoute();
              } else {
                setRouteMode((v) => !v);
              }
            }}
            onRouteMapClick={handleRouteMapClick}
            onClearRoute={handleClearRoute}
            onRouteToPoi={handleRouteToPoi}
            onToggleTreasureHunt={handleToggleTreasureHunt}
            onToggleCheckpointRace={handleToggleCheckpointRace}
            onToggleArcadeMode={handleToggleArcadeMode}
          />
        );
      })}
    </>
  );
};

export function mountMapWorldReactRoot(deps: MapWorldControllerDeps) {
  savedDeps = deps;
  if (reactRoot) return;
  let host = document.getElementById('map-world-root');
  if (!host) {
    host = document.createElement('div');
    host.id = 'map-world-root';
    document.body.appendChild(host);
  }
  reactRoot = createRoot(host);
  reactRoot.render(<MapWorldApp deps={deps} />);
}

export function unmountMapWorldReactRoot(): boolean {
  if (!reactRoot) return false;
  const host = document.getElementById('map-world-root');
  if (host) {
    host.querySelectorAll('canvas').forEach((canvas) => {
      try {
        const gl =
          canvas.getContext('webgl2') ||
          canvas.getContext('webgl');
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // ignore WebGL lose context error
      }
    });
  }
  try {
    reactRoot.unmount();
  } catch {
    // ignore unmount error
  }
  reactRoot = null;
  bus = null;
  pendingAction = null;
  host?.remove();
  return true;
}

export function triggerMapWorldAction(
  action: 'toggle' | 'map2d' | 'map3d' | 'globe' | 'all' | 'close',
  deps?: MapWorldControllerDeps
) {
  if (deps) savedDeps = deps;
  if (action === 'close') {
    bus?.closeAll();
    window.setTimeout(() => {
      unmountMapWorldReactRoot();
    }, 120);
    return;
  }
  const run = () => {
    if (!bus) return;
    if (action === 'toggle') bus.toggleLauncher();
    else bus.openWindow(action);
  };
  if (bus) {
    run();
  } else if (savedDeps) {
    pendingAction = run;
    mountMapWorldReactRoot(savedDeps);
  }
}

export function triggerMapPoiSearch(category: PoiCategory, deps?: MapWorldControllerDeps) {
  if (deps) savedDeps = deps;
  const run = () => {
    if (!bus) return;
    bus.searchPoi(category);
  };
  if (bus) {
    run();
  } else if (savedDeps) {
    pendingAction = run;
    mountMapWorldReactRoot(savedDeps);
  }
}
