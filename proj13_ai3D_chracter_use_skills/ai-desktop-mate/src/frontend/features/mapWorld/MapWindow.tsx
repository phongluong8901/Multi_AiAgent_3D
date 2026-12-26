import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Map, {
  Layer,
  Marker,
  NavigationControl,
  Source,
  useControl,
  type MapLayerMouseEvent,
  type MapRef,
} from 'react-map-gl/maplibre';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import MaplibreGeocoder from '@maplibre/maplibre-gl-geocoder';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Building2,
  Coffee,
  Compass,
  Cpu,
  Crosshair,
  Eye,
  Flag,
  Footprints,
  Fuel,
  Gamepad2,
  Gauge,
  Gift,
  Globe2,
  Heart,
  Landmark,
  Layers,
  Link2,
  LocateFixed,
  LogIn,
  LogOut,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Navigation2,
  Radio,
  Rocket,
  RotateCw,
  Route,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Unlink2,
  Utensils,
  Video,
  X,
  Zap,
} from 'lucide-react';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@maplibre/maplibre-gl-geocoder/dist/maplibre-gl-geocoder.css';
import {
  formatDistanceVi,
  lerpAngleDeg,
  MAP_ATMOSPHERE_THEMES,
  MAP_BASE_STYLES,
  nominatimGeocoderApi,
  POI_CATEGORY_META,
  type DuckTravelStyle,
  type LngLatPoint,
  type MapAtmosphereTheme,
  type MapBaseStyleId,
  type OsrmRouteResult,
  type PoiCategory,
  type PoiItem,
  type TreasureStarItem,
} from './mapData';
import {
  activateMicroDuckOnnxForMap,
  adjustDuckFlightAltitude,
  commandDuckMoveInMap,
  enterMapInfiltration,
  exitMapInfiltration,
  registerMapBuildingCollider,
  registerMapBuildingCollisionChecker,
  setDuckMapAutoRoam,
  setDuckMapAutoScale,
  setDuckMapChaseCamera,
  setDuckMapControlMode,
  setDuckMapScale,
  setDuckMapTravelStyle,
  setDuckMapWallCollision,
  startMapArcadeMode,
  stopMapArcadeMode,
  stopMapCheckpointRace,
  switchMapRobotCharacter,
  toggleMapRollersBoost,
  triggerDuckMapJump,
  triggerMapStreetSkill,
  updateMapWindowProjection,
  type MapInfiltrationState,
  type MapRobotKind,
  type MapWindowKind,
} from './mapDuckBridge';
import { createDuck3dMapLayer } from './duck3dMapLayer';
import { createMapBuildingCollider } from './mapBuildingCollider';

// Dang ky URL worker MapLibre v6 cho Vite & Tauri WebView2
maplibregl.setWorkerUrl(maplibreWorkerUrl);

export interface WindowBoxGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}

export interface SyncedCameraPayload {
  lng: number;
  lat: number;
  zoom: number;
  source: MapWindowKind | 'system';
  seq: number;
  bearing?: number;
  speedKmh?: number;
  remainingM?: number;
  chase?: boolean;
  forceZoom?: boolean;
}

export interface MapWindowProps {
  kind: MapWindowKind;
  box: WindowBoxGeometry;
  isMaximized?: boolean;
  atmosphere?: MapAtmosphereTheme;
  userLocation: LngLatPoint;
  duckGeo: { lng: number; lat: number; headingDeg: number } | null;
  infiltration: Readonly<MapInfiltrationState>;
  syncMaps: boolean;
  syncedCamera: SyncedCameraPayload | null;
  routeMode: boolean;
  routeStart: LngLatPoint | null;
  routeEnd: LngLatPoint | null;
  activeRoute: OsrmRouteResult | null;
  pois: PoiItem[];
  treasures: TreasureStarItem[];
  treasureActive: boolean;
  onFocus: (kind: MapWindowKind) => void;
  onToggleMaximize?: (kind: MapWindowKind) => void;
  onBoxChange: (kind: MapWindowKind, next: WindowBoxGeometry) => void;
  onClose: (kind: MapWindowKind) => void;
  onLocationChange: (loc: LngLatPoint) => void;
  onRequestRelocate: () => void;
  onBoundsHitboxSync: () => void;
  onToggleSyncMaps: () => void;
  onCameraBroadcast: (source: MapWindowKind, lng: number, lat: number, zoom: number) => void;
  onToggleRouteMode: () => void;
  onRouteMapClick: (kind: MapWindowKind, lng: number, lat: number, bounds: { left: number; top: number; width: number; height: number }, zoom: number) => void;
  onClearRoute: () => void;
  onRouteToPoi: (kind: MapWindowKind, poi: PoiItem, bounds: { left: number; top: number; width: number; height: number }, zoom: number) => void;
  onToggleTreasureHunt: (kind: MapWindowKind, center: { lng: number; lat: number }, bounds: { left: number; top: number; width: number; height: number }, zoom: number) => void;
  onToggleCheckpointRace?: (kind: MapWindowKind, center: { lng: number; lat: number }, bounds: { left: number; top: number; width: number; height: number }, zoom: number) => void;
  onToggleArcadeMode?: (kind: MapWindowKind, mode: 'treasure' | 'escape', center: { lng: number; lat: number }, bounds: { left: number; top: number; width: number; height: number }, zoom: number) => void;
}

function GeocoderControl({
  onSelectLocation,
}: {
  onSelectLocation: (lng: number, lat: number, label: string) => void;
}) {
  const cbRef = useRef(onSelectLocation);
  cbRef.current = onSelectLocation;

  useControl<MaplibreGeocoder>(
    () => {
      const ctrl = new MaplibreGeocoder(nominatimGeocoderApi, {
        maplibregl: maplibregl as unknown as typeof import('maplibre-gl'),
        showResultsWhileTyping: false,
        minLength: 2,
        limit: 6,
        placeholder: 'Tìm địa điểm...',
      });
      ctrl.on('result', (evt) => {
        const pt = evt.result?.geometry as { coordinates?: number[] } | undefined;
        const coords = evt.result?.center || pt?.coordinates;
        if (coords && coords.length >= 2) {
          cbRef.current(
            Number(coords[0]),
            Number(coords[1]),
            evt.result?.place_name || evt.result?.text || 'Vị trí tìm kiếm'
          );
        }
      });
      return ctrl;
    },
    { position: 'top-right' }
  );

  return null;
}

function buildExtrusionColorExpr(isDark: boolean, themeId: MapAtmosphereTheme) {
  if (!isDark) {
    return [
      'interpolate',
      ['linear'],
      ['coalesce', ['to-number', ['get', 'render_height']], ['to-number', ['get', 'height']], 18],
      0,
      '#e2e8f0',
      22,
      '#cbd5e1',
      55,
      '#94a3b8',
      115,
      '#64748b',
    ] as unknown as maplibregl.DataDrivenPropertyValueSpecification<string>;
  }
  const stops = MAP_ATMOSPHERE_THEMES[themeId].buildingStops;
  return [
    'interpolate',
    ['linear'],
    ['coalesce', ['to-number', ['get', 'render_height']], ['to-number', ['get', 'height']], 18],
    stops[0],
    stops[1],
    stops[2],
    stops[3],
    stops[4],
    stops[5],
    stops[6],
    stops[7],
  ] as unknown as maplibregl.DataDrivenPropertyValueSpecification<string>;
}

function ensure3DBuildingsLayer(
  map: maplibregl.Map,
  enabled: boolean,
  isDark: boolean,
  themeId: MapAtmosphereTheme = 'cyber_night'
) {
  const style = map.getStyle();
  if (!style || !style.sources) return;

  for (const layer of style.layers || []) {
    const srcLayer = (layer as { 'source-layer'?: string })['source-layer'];
    if (
      layer.id !== '3d-buildings-extrusion' &&
      layer.type === 'fill-extrusion' &&
      (layer.id.includes('building') || srcLayer === 'building')
    ) {
      map.setLayoutProperty(layer.id, 'visibility', enabled ? 'visible' : 'none');
    }
  }

  if (map.getLayer('3d-buildings-extrusion')) {
    map.setLayoutProperty('3d-buildings-extrusion', 'visibility', enabled ? 'visible' : 'none');
    if (enabled) {
      map.setPaintProperty(
        '3d-buildings-extrusion',
        'fill-extrusion-color',
        buildExtrusionColorExpr(isDark, themeId)
      );
    }
    return;
  }
  if (!enabled) {
    // Trên Map 2D hoặc nền Vệ tinh, vẫn đảm bảo có lớp chân đế tòa nhà siêu mờ (opacity 0.001)
    // để MapLibre tải vector tiles phục vụ chống xuyên tường chuẩn Polygon 2D!
    const hasBuildingSourceLayer = (style.layers || []).some((l) => {
      const sl = (l as { 'source-layer'?: string })['source-layer'];
      return Boolean(sl && sl.toLowerCase().includes('building'));
    });
    if (!hasBuildingSourceLayer && !map.getLayer('building-collision-footprint')) {
      const customId = 'openfreemap-3d-buildings';
      if (!map.getSource(customId)) {
        map.addSource(customId, {
          type: 'vector',
          url: 'https://tiles.openfreemap.org/planet',
        });
      }
      try {
        map.addLayer({
          id: 'building-collision-footprint',
          source: customId,
          'source-layer': 'building',
          type: 'fill',
          minzoom: 12,
          paint: {
            'fill-color': '#38bdf8',
            'fill-opacity': 0.001,
          },
        });
      } catch {
        // ignore if style transitioning
      }
    }
    return;
  }

  let vectorSourceId = 'openmaptiles';
  if (!style.sources[vectorSourceId]) {
    const customId = 'openfreemap-3d-buildings';
    if (!map.getSource(customId)) {
      map.addSource(customId, {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      });
    }
    vectorSourceId = customId;
  }

  for (const layer of style.layers || []) {
    const srcLayer = (layer as { 'source-layer'?: string })['source-layer'];
    if (layer.type === 'fill' && (layer.id.includes('building') || srcLayer === 'building')) {
      map.setLayoutProperty(layer.id, 'visibility', 'none');
    }
  }

  let beforeLayerId: string | undefined;
  for (const layer of style.layers || []) {
    const layout = layer.layout as Record<string, unknown> | undefined;
    if (layer.type === 'symbol' && layout && layout['text-field']) {
      beforeLayerId = layer.id;
      break;
    }
  }

  map.addLayer(
    {
      id: '3d-buildings-extrusion',
      source: vectorSourceId,
      'source-layer': 'building',
      type: 'fill-extrusion',
      minzoom: 12,
      paint: {
        'fill-extrusion-color': buildExtrusionColorExpr(isDark, themeId),
        'fill-extrusion-height': [
          'max',
          12,
          ['coalesce', ['to-number', ['get', 'render_height']], ['to-number', ['get', 'height']], 20],
        ],
        'fill-extrusion-base': [
          'coalesce',
          ['to-number', ['get', 'render_min_height']],
          ['to-number', ['get', 'min_height']],
          0,
        ],
        'fill-extrusion-vertical-gradient': true,
        'fill-extrusion-opacity': 0.92,
      },
    },
    beforeLayerId
  );
}

function renderPoiIcon(category: PoiCategory) {
  if (category === 'cafe') return <Coffee size={11} color="#ffffff" />;
  if (category === 'restaurant') return <Utensils size={11} color="#ffffff" />;
  if (category === 'fuel') return <Fuel size={11} color="#ffffff" />;
  return <Landmark size={11} color="#ffffff" />;
}

const STYLE_CYCLE: MapBaseStyleId[] = ['dark_matter', 'satellite', 'fiord', 'liberty'];

const WINDOW_TITLES: Record<MapWindowKind, string> = {
  map2d: 'Map 2D (Phẳng)',
  map3d: 'Map 3D (Buildings)',
  globe: 'Map Globe 3D (Địa Cầu)',
  fpv: 'Góc Nhìn Thứ 1 (FPV)',
};

export const MapWindow: React.FC<MapWindowProps> = ({
  kind,
  box,
  isMaximized,
  atmosphere = 'cyber_night',
  userLocation,
  duckGeo,
  infiltration,
  syncMaps,
  syncedCamera,
  routeMode,
  routeStart,
  routeEnd,
  activeRoute,
  pois,
  treasures,
  treasureActive,
  onFocus,
  onToggleMaximize,
  onBoxChange,
  onClose,
  onLocationChange,
  onRequestRelocate,
  onBoundsHitboxSync,
  onToggleSyncMaps,
  onCameraBroadcast,
  onToggleRouteMode,
  onRouteMapClick,
  onClearRoute,
  onRouteToPoi,
  onToggleTreasureHunt,
  onToggleCheckpointRace,
  onToggleArcadeMode,
}) => {
  const mapRef = useRef<MapRef | null>(null);
  const winRef = useRef<HTMLDivElement | null>(null);
  const lastAppliedSyncSeqRef = useRef<number>(0);
  const manualCamPauseUntilRef = useRef<number>(0);
  const [camPresetIdx, setCamPresetIdx] = useState<number>(1); // 0=Gần, 1=Vừa, 2=Xa

  const [baseStyle, setBaseStyle] = useState<MapBaseStyleId>('dark_matter');
  const [viewState, setViewState] = useState(() => ({
    longitude: userLocation.lng,
    latitude: userLocation.lat,
    zoom: kind === 'globe' ? 2.2 : kind === 'fpv' ? 18.4 : kind === 'map3d' ? 15.8 : 14.5,
    pitch: kind === 'fpv' ? 80 : kind === 'map3d' ? 60 : kind === 'globe' ? 14 : 0,
    bearing: kind === 'map3d' ? -22 : 0,
  }));

  const [pinMode, setPinMode] = useState<boolean>(false);
  const [autoSpinGlobe, setAutoSpinGlobe] = useState<boolean>(kind === 'globe');
  const [selectedPoiId, setSelectedPoiId] = useState<string | null>(null);
  const buildings3d = kind === 'map3d' || kind === 'fpv';
  const isDuckInsideThis = infiltration.active && infiltration.windowId === kind;

  const getBodyBounds = useCallback(() => {
    const bodyEl = winRef.current?.querySelector('.map-win-body');
    const rect = (bodyEl || winRef.current)?.getBoundingClientRect();
    if (!rect) return null;
    return {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    };
  }, []);

  // Bay theo vị trí người dùng khi người dùng tìm hoặc định vị lại
  useEffect(() => {
    const inst = mapRef.current?.getMap();
    if (!inst) return;
    inst.flyTo({
      center: [userLocation.lng, userLocation.lat],
      duration: 900,
    });
  }, [userLocation.lng, userLocation.lat]);

  // Nhận camera đồng bộ từ 2 cửa sổ còn lại hoặc từ Vịt đang chạy OSRM / WASD
  useEffect(() => {
    if (!syncedCamera) return;
    if (syncedCamera.seq === lastAppliedSyncSeqRef.current) return;
    if (syncedCamera.source === kind) return;
    if (syncedCamera.source !== 'system' && !syncMaps) return;
    lastAppliedSyncSeqRef.current = syncedCamera.seq;

    if (kind === 'globe' && syncedCamera.source === 'system') {
      setAutoSpinGlobe(false);
    }

    setViewState((prev) => {
      if (kind === 'fpv') {
        const altZoomOffset = Math.min(1.6, Math.max(0, infiltration.altitudeM) * 0.01);
        const fpvZoom = (infiltration.travelStyle === 'ironman' ? 17.8 : 18.6) - altZoomOffset;
        const nextBearing =
          typeof syncedCamera.bearing === 'number'
            ? lerpAngleDeg(prev.bearing, syncedCamera.bearing, 0.35)
            : prev.bearing;
        // Đẩy tâm camera FPV nhích ~9m về phía trước để thấy đường phố mở rộng
        const rad = (nextBearing * Math.PI) / 180;
        const cosLat = Math.max(0.2, Math.cos((syncedCamera.lat * Math.PI) / 180));
        const aheadLat = syncedCamera.lat + (Math.cos(rad) * 9) / 111320;
        const aheadLng = syncedCamera.lng + (Math.sin(rad) * 9) / (111320 * cosLat);
        return {
          ...prev,
          longitude: aheadLng,
          latitude: aheadLat,
          zoom: fpvZoom,
          pitch: 81,
          bearing: nextBearing,
        };
      }
      if (
        kind === 'map3d' &&
        syncedCamera.source === 'system' &&
        syncedCamera.chase &&
        infiltration.chaseCamera
      ) {
        // Tôn trọng thao tác xoay/kéo chuột thủ công của người dùng (không giật camera ngược lại!)
        const userControllingCam = performance.now() < manualCamPauseUntilRef.current;
        if (userControllingCam) {
          return {
            ...prev,
            longitude: syncedCamera.lng,
            latitude: syncedCamera.lat,
          };
        }
        // Ở chế độ Camera-Relative ('camera'), bám mượt tọa độ (lng, lat) và giữ nguyên góc xoay người dùng chọn!
        // Chỉ xoay góc nhìn sau lưng nhân vật khi ở chế độ 'steer' (Lái 3D) hoặc đang chạy tuyến OSRM.
        const shouldAutoRotateBearing =
          infiltration.controlMode === 'steer' || infiltration.routeFollowing;
        const nextBearing =
          shouldAutoRotateBearing && typeof syncedCamera.bearing === 'number'
            ? lerpAngleDeg(prev.bearing, syncedCamera.bearing, 0.22)
            : prev.bearing;
        return {
          ...prev,
          longitude: syncedCamera.lng,
          latitude: syncedCamera.lat,
          bearing: nextBearing,
        };
      }
      const nextZoom =
        kind === 'globe'
          ? prev.zoom
          : syncedCamera.forceZoom
            ? syncedCamera.zoom
            : syncedCamera.source === 'globe'
              ? prev.zoom
              : syncedCamera.source === 'system'
                ? prev.zoom
                : syncedCamera.zoom;
      return {
        ...prev,
        longitude: syncedCamera.lng,
        latitude: syncedCamera.lat,
        zoom: nextZoom,
      };
    });
  }, [syncedCamera, kind, syncMaps, infiltration.travelStyle, infiltration.chaseCamera, infiltration.controlMode, infiltration.routeFollowing]);

  const focusCameraOnRobot = useCallback(
    (presetOverride?: number) => {
      const inst = mapRef.current?.getMap();
      const targetGeo = infiltration.duckGeo || duckGeo;
      if (!inst || !targetGeo) return;
      const idx = presetOverride ?? camPresetIdx;
      const presets = [
        { zoom: 17.8, pitch: 66 }, // Gần (chi tiết khớp ONNX)
        { zoom: 16.9, pitch: 58 }, // Vừa (dễ điều khiển & quan sát phố)
        { zoom: 15.7, pitch: 44 }, // Xa (toàn cảnh đường đua / khu phố)
      ];
      const p = presets[idx] || presets[1];
      manualCamPauseUntilRef.current = 0;
      inst.flyTo({
        center: [targetGeo.lng, targetGeo.lat],
        zoom: kind === 'map2d' ? Math.max(15.6, p.zoom - 0.5) : p.zoom,
        pitch: kind === 'map2d' ? 0 : p.pitch,
        duration: 550,
      });
    },
    [camPresetIdx, duckGeo, infiltration.duckGeo, kind]
  );

  useEffect(() => {
    if (!isDuckInsideThis) return;
    const onFocusCam = () => focusCameraOnRobot();
    const onRotateCam = (ev: Event) => {
      const deltaDeg = Number((ev as CustomEvent)?.detail?.deltaDeg || 45);
      const inst = mapRef.current?.getMap();
      if (!inst) return;
      manualCamPauseUntilRef.current = performance.now() + 2400;
      inst.easeTo({ bearing: inst.getBearing() + deltaDeg, duration: 280 });
    };
    window.addEventListener('duck-map-focus-camera', onFocusCam);
    window.addEventListener('duck-map-rotate-camera', onRotateCam);
    return () => {
      window.removeEventListener('duck-map-focus-camera', onFocusCam);
      window.removeEventListener('duck-map-rotate-camera', onRotateCam);
    };
  }, [focusCameraOnRobot, isDuckInsideThis]);

  const syncWindowBoundsToBridge = useCallback(
    (zoomOverride?: number, bearingOverride?: number, pitchOverride?: number) => {
      const rect = getBodyBounds();
      if (!rect) return;
      const inst = mapRef.current?.getMap();
      updateMapWindowProjection(kind, {
        bounds: rect,
        zoom: zoomOverride ?? inst?.getZoom() ?? viewState.zoom,
        bearing: bearingOverride ?? inst?.getBearing() ?? viewState.bearing,
        pitch: pitchOverride ?? inst?.getPitch() ?? viewState.pitch,
        project: (lng, lat) => {
          if (!inst) return null;
          const pt = inst.project([lng, lat]);
          return { x: pt.x, y: pt.y };
        },
      });
    },
    [getBodyBounds, kind, viewState.zoom, viewState.bearing, viewState.pitch]
  );

  useEffect(() => {
    if (isDuckInsideThis) {
      syncWindowBoundsToBridge();
    }
  }, [
    isDuckInsideThis,
    box,
    viewState.longitude,
    viewState.latitude,
    viewState.zoom,
    viewState.bearing,
    viewState.pitch,
    syncWindowBoundsToBridge,
  ]);

  // Tự xoay Quả Địa Cầu mượt mà (tạm dừng khi đang có Vịt chạy hoặc sync camera)
  useEffect(() => {
    if (kind !== 'globe' || !autoSpinGlobe || isDuckInsideThis || infiltration.routeFollowing || infiltration.wasdDriving) {
      return;
    }
    const timer = window.setInterval(() => {
      setViewState((vs) => ({
        ...vs,
        longitude: ((vs.longitude + 0.3 + 180) % 360) - 180,
      }));
    }, 50);
    return () => window.clearInterval(timer);
  }, [kind, autoSpinGlobe, isDuckInsideThis, infiltration.routeFollowing, infiltration.wasdDriving]);

  const configureLoadedStyle = useCallback(
    (inst: maplibregl.Map, styleOverride?: MapBaseStyleId) => {
      const styleId = styleOverride ?? baseStyle;
      const isDark = MAP_BASE_STYLES[styleId].dark;
      const theme = MAP_ATMOSPHERE_THEMES[atmosphere];
      if (kind === 'globe') {
        try {
          inst.setProjection({ type: 'globe' });
        } catch {
          // ignore if unsupported in transition
        }
        try {
          const mapWithSky = inst as maplibregl.Map & { setSky?: (sky: Record<string, unknown>) => void };
          mapWithSky.setSky?.({
            'sky-color': theme.skyColor,
            'horizon-color': theme.horizonColor,
            'fog-color': theme.fogColor,
          });
        } catch {
          // optional sky API
        }
      } else {
        try {
          inst.setProjection({ type: 'mercator' });
        } catch {
          // ignore
        }
        if (kind === 'fpv' || kind === 'map3d') {
          try {
            const mapWithSky = inst as maplibregl.Map & { setSky?: (sky: Record<string, unknown>) => void };
            mapWithSky.setSky?.({
              'sky-color': theme.skyColor,
              'horizon-color': theme.horizonColor,
              'fog-color': theme.fogColor,
            });
          } catch {
            // optional sky API
          }
        }
      }
      ensure3DBuildingsLayer(inst, buildings3d, isDark, atmosphere);
      if (kind === 'map2d' || kind === 'map3d') {
        const duckLayerId = `duck-3d-world-avatar-${kind}`;
        if (!inst.getLayer(duckLayerId)) {
          try {
            inst.addLayer(createDuck3dMapLayer(kind, duckLayerId));
          } catch {
            // ignore if style not ready
          }
        }
      }
    },
    [kind, buildings3d, baseStyle, atmosphere]
  );

  useEffect(() => {
    const inst = mapRef.current?.getMap();
    if (!inst) return;
    try {
      configureLoadedStyle(inst);
    } catch {
      // ignore if style loading
    }
  }, [atmosphere, configureLoadedStyle]);

  // Kích hoạt kiểm tra va chạm chân đế tòa nhà GeoJSON Polygon chuẩn game trên cả Map 3D & Map 2D
  useEffect(() => {
    if (!isDuckInsideThis) return;
    const inst = mapRef.current?.getMap();
    if (!inst) return;

    let onSourceData: (() => void) | null = null;
    if (kind === 'map3d' || kind === 'map2d') {
      const collider = createMapBuildingCollider(inst);
      collider.refresh(true);
      registerMapBuildingCollider(collider);
      registerMapBuildingCollisionChecker(null);
      onSourceData = () => {
        collider.refresh(true);
      };
      inst.on('idle', onSourceData);
      inst.on('sourcedata', onSourceData);
    } else {
      registerMapBuildingCollider(null);
      registerMapBuildingCollisionChecker(null);
    }
    inst.triggerRepaint();
    return () => {
      if (onSourceData) {
        inst.off('idle', onSourceData);
        inst.off('sourcedata', onSourceData);
      }
      if (kind === 'map3d' || kind === 'map2d') {
        registerMapBuildingCollider(null);
        registerMapBuildingCollisionChecker(null);
      }
    };
  }, [isDuckInsideThis, kind, baseStyle]);

  const cycleBaseStyle = () => {
    const nextIdx = (STYLE_CYCLE.indexOf(baseStyle) + 1) % STYLE_CYCLE.length;
    const nextStyle = STYLE_CYCLE[nextIdx];
    setBaseStyle(nextStyle);
    const inst = mapRef.current?.getMap();
    if (inst) {
      inst.once('style.load', () => {
        configureLoadedStyle(inst, nextStyle);
      });
    }
  };

  const startHeaderDrag = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    onFocus(kind);
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { ...box };
    const onMove = (ev: MouseEvent) => {
      const vw = window.innerWidth || 1920;
      const vh = window.innerHeight || 1080;
      const nx = Math.max(8, Math.min(vw - 180, orig.x + (ev.clientX - startX)));
      const ny = Math.max(8, Math.min(vh - 100, orig.y + (ev.clientY - startY)));
      onBoxChange(kind, { ...orig, x: nx, y: ny });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      onBoundsHitboxSync();
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onFocus(kind);
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { ...box };
    const onMove = (ev: MouseEvent) => {
      const nw = Math.max(300, orig.width + (ev.clientX - startX));
      const nh = Math.max(260, orig.height + (ev.clientY - startY));
      onBoxChange(kind, { ...orig, width: nw, height: nh });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      onBoundsHitboxSync();
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleToggleDuckInfiltration = () => {
    if (isDuckInsideThis) {
      exitMapInfiltration(true);
      return;
    }
    const rect = getBodyBounds();
    if (!rect) return;
    const inst = mapRef.current?.getMap();
    const spawnGeo = duckGeo || { lng: viewState.longitude, lat: viewState.latitude };
    enterMapInfiltration(kind, rect, viewState.zoom, {
      lng: spawnGeo.lng,
      lat: spawnGeo.lat,
    }, {
      bearing: inst?.getBearing() ?? viewState.bearing,
      pitch: inst?.getPitch() ?? viewState.pitch,
      project: (lng, lat) => {
        if (!inst) return null;
        const pt = inst.project([lng, lat]);
        return { x: pt.x, y: pt.y };
      },
    });
  };

  const handleMapClick = (e: MapLayerMouseEvent) => {
    const { lng, lat } = e.lngLat;
    setSelectedPoiId(null);
    if (routeMode) {
      const rect = getBodyBounds();
      if (rect) {
        onRouteMapClick(kind, lng, lat, rect, viewState.zoom);
      }
      return;
    }
    if (pinMode) {
      setPinMode(false);
      onLocationChange({
        lng,
        lat,
        label: `Ghim (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        source: 'manual',
      });
      return;
    }
    if (isDuckInsideThis && !infiltration.routeFollowing && !infiltration.wasdDriving) {
      commandDuckMoveInMap(kind, lng, lat);
    }
  };

  const routeGeoJson = useMemo(() => {
    if (!activeRoute || activeRoute.coordinates.length < 2) return null;
    return {
      type: 'Feature' as const,
      properties: {},
      geometry: {
        type: 'LineString' as const,
        coordinates: activeRoute.coordinates,
      },
    };
  }, [activeRoute]);

  const collectedStars = treasures.filter((t) => t.collected).length;

  const cycleTravelStyle = () => {
    const order: DuckTravelStyle[] = ['walk', 'ironman', 'santa'];
    const next = order[(order.indexOf(infiltration.travelStyle) + 1) % order.length];
    setDuckMapTravelStyle(next);
  };

  const travelStyleLabel =
    infiltration.travelStyle === 'ironman'
      ? 'Iron Man'
      : infiltration.travelStyle === 'santa'
        ? 'Xe Tuần Lộc'
        : 'Đi bộ';

  return (
    <div
      ref={winRef}
      className={`map-floating-window ${isDuckInsideThis ? 'duck-active' : ''}`}
      style={{
        left: `${box.x}px`,
        top: `${box.y}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
        zIndex: box.zIndex,
      }}
      onMouseDown={() => onFocus(kind)}
    >
      {/* Window Titlebar */}
      <div
        className="map-win-header"
        onMouseDown={startHeaderDrag}
        onDoubleClick={() => onToggleMaximize?.(kind)}
      >
        <div className="map-win-title-wrap">
          {kind === 'globe' ? (
            <Globe2 size={14} color="#38bdf8" />
          ) : kind === 'fpv' ? (
            <Eye size={14} color="#f59e0b" />
          ) : kind === 'map3d' ? (
            <Building2 size={14} color="#a78bfa" />
          ) : (
            <MapIcon size={14} color="#34d399" />
          )}
          <span className="map-win-title">{WINDOW_TITLES[kind]}</span>
          {kind === 'fpv' && <span className="map-win-badge">FPV CAM</span>}
          {isDuckInsideThis && (
            <span className={`map-win-badge ${infiltration.onnxActive ? 'onnx' : 'duck'}`}>
              {infiltration.onnxActive ? 'ONNX 3D' : '3D IN MAP'}
            </span>
          )}
        </div>
        <div className="map-win-actions">
          {onToggleMaximize && (
            <button
              type="button"
              className="map-icon-btn"
              title={isMaximized ? 'Thu nhỏ về lưới 4 góc' : 'Phóng to bản đồ (Focus)'}
              onClick={() => onToggleMaximize(kind)}
            >
              {isMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}
          <button
            type="button"
            className="map-icon-btn"
            title={syncMaps ? 'Đang liên kết 3 Map (Click để tách rời)' : 'Đang tách rời 3 Map (Click để liên kết)'}
            style={
              syncMaps
                ? { background: 'rgba(14, 165, 233, 0.36)', borderColor: '#38bdf8', color: '#e0f2fe' }
                : undefined
            }
            onClick={onToggleSyncMaps}
          >
            {syncMaps ? <Link2 size={13} /> : <Unlink2 size={13} />}
          </button>
          <button
            type="button"
            className="map-icon-btn"
            title="Dẫn đường thực tế OSRM (Click điểm A -> điểm B)"
            style={
              routeMode || activeRoute
                ? { background: 'rgba(16, 185, 129, 0.42)', borderColor: '#34d399', color: '#ecfdf5' }
                : undefined
            }
            onClick={onToggleRouteMode}
          >
            <Route size={13} />
          </button>
          <button
            type="button"
            className="map-icon-btn"
            title="Chế độ Đua Checkpoint 3D trên đường phố thật"
            style={
              infiltration.race.active
                ? { background: 'rgba(16, 185, 129, 0.45)', borderColor: '#34d399', color: '#ecfdf5' }
                : undefined
            }
            onClick={() => {
              const rect = getBodyBounds();
              if (rect && onToggleCheckpointRace) {
                onToggleCheckpointRace(
                  kind,
                  { lng: viewState.longitude, lat: viewState.latitude },
                  rect,
                  viewState.zoom
                );
              }
            }}
          >
            <Flag size={13} />
          </button>
          <button
            type="button"
            className="map-icon-btn"
            title="Săn Kho Báu Combo 60s (x5 Combo + Nam Châm / Turbo)"
            style={
              infiltration.arcade.active && infiltration.arcade.mode === 'treasure'
                ? { background: 'rgba(245, 158, 11, 0.45)', borderColor: '#fbbf24', color: '#fef08a' }
                : undefined
            }
            onClick={() => {
              const rect = getBodyBounds();
              if (rect && onToggleArcadeMode) {
                onToggleArcadeMode(
                  kind,
                  'treasure',
                  { lng: viewState.longitude, lat: viewState.latitude },
                  rect,
                  viewState.zoom
                );
              } else if (rect) {
                onToggleTreasureHunt(
                  kind,
                  { lng: viewState.longitude, lat: viewState.latitude },
                  rect,
                  viewState.zoom
                );
              }
            }}
          >
            <Star size={13} />
          </button>
          <button
            type="button"
            className="map-icon-btn"
            title="Trốn Drone Tuần Tra 3D (3 Tim + Bấm Q tung Sóng Xung Kích)"
            style={
              infiltration.arcade.active && infiltration.arcade.mode === 'escape'
                ? { background: 'rgba(239, 68, 68, 0.48)', borderColor: '#f87171', color: '#fecaca' }
                : undefined
            }
            onClick={() => {
              const rect = getBodyBounds();
              if (rect && onToggleArcadeMode) {
                onToggleArcadeMode(
                  kind,
                  'escape',
                  { lng: viewState.longitude, lat: viewState.latitude },
                  rect,
                  viewState.zoom
                );
              }
            }}
          >
            <Radio size={13} />
          </button>
          <button
            type="button"
            className="map-icon-btn"
            title={`Đổi nền bản đồ (${MAP_BASE_STYLES[baseStyle].label})`}
            onClick={cycleBaseStyle}
          >
            <Layers size={13} />
          </button>
          <button
            type="button"
            className="map-icon-btn"
            title="Định vị GPS/IP tự động"
            onClick={onRequestRelocate}
          >
            <LocateFixed size={13} />
          </button>
          <button
            type="button"
            className="map-icon-btn"
            title="Ghim thủ công (Click lên Map)"
            style={
              pinMode
                ? { background: 'rgba(245, 158, 11, 0.45)', borderColor: '#fbbf24', color: '#fef08a' }
                : undefined
            }
            onClick={() => setPinMode((v) => !v)}
          >
            <MapPin size={13} />
          </button>
          {kind === 'globe' && (
            <button
              type="button"
              className="map-icon-btn"
              title="Bật/Tắt tự xoay Quả Địa Cầu"
              style={
                autoSpinGlobe
                  ? { background: 'rgba(56, 189, 248, 0.38)', borderColor: '#38bdf8', color: '#e0f2fe' }
                  : undefined
              }
              onClick={() => setAutoSpinGlobe((v) => !v)}
            >
              <Compass size={13} />
            </button>
          )}
          <button
            type="button"
            className="map-icon-btn"
            title="Về vị trí của bạn"
            onClick={() => {
              mapRef.current?.getMap().flyTo({
                center: [userLocation.lng, userLocation.lat],
                zoom: kind === 'globe' ? 3.2 : kind === 'fpv' ? 18.4 : kind === 'map3d' ? 16.2 : 14.5,
                pitch: kind === 'fpv' ? 80 : kind === 'map3d' ? 58 : kind === 'globe' ? 14 : 0,
                bearing: kind === 'map3d' ? -20 : 0,
                duration: 900,
              });
            }}
          >
            <Crosshair size={13} />
          </button>
          <button
            type="button"
            className="map-icon-btn danger"
            title="Đóng cửa sổ bản đồ"
            onClick={() => {
              if (isDuckInsideThis) exitMapInfiltration(false);
              onClose(kind);
            }}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Map Body */}
      <div className={`map-win-body ${kind === 'globe' ? 'is-globe' : ''}`}>
        <Map
          ref={mapRef}
          mapLib={maplibregl}
          maxPitch={85}
          {...viewState}
          onMove={(evt) => {
            setViewState(evt.viewState);
            if (evt.originalEvent) {
              manualCamPauseUntilRef.current = performance.now() + 2200;
            }
            if (isDuckInsideThis) {
              syncWindowBoundsToBridge(
                evt.viewState.zoom,
                evt.viewState.bearing,
                evt.viewState.pitch
              );
            }
            if (syncMaps && evt.originalEvent) {
              onCameraBroadcast(kind, evt.viewState.longitude, evt.viewState.latitude, evt.viewState.zoom);
            }
          }}
          onLoad={(evt) => {
            configureLoadedStyle(evt.target);
            if (isDuckInsideThis) {
              syncWindowBoundsToBridge(
                evt.target.getZoom(),
                evt.target.getBearing(),
                evt.target.getPitch()
              );
            }
          }}
          onClick={handleMapClick}
          mapStyle={MAP_BASE_STYLES[baseStyle].style}
          style={{ width: '100%', height: '100%' }}
        >
          {kind !== 'fpv' && (
            <GeocoderControl
              onSelectLocation={(lng, lat, label) => {
                onLocationChange({ lng, lat, label, source: 'search' });
                if (syncMaps) {
                  onCameraBroadcast(kind, lng, lat, kind === 'globe' ? 14.5 : viewState.zoom);
                }
              }}
            />
          )}
          <NavigationControl position="top-right" visualizePitch />

          {/* Tuyến đường OSRM thực tế */}
          {routeGeoJson && (
            <Source id={`duck-osrm-route-${kind}`} type="geojson" data={routeGeoJson}>
              <Layer
                id={`duck-osrm-route-glow-${kind}`}
                type="line"
                layout={{ 'line-join': 'round', 'line-cap': 'round' }}
                paint={{
                  'line-color': '#38bdf8',
                  'line-width': 9,
                  'line-opacity': 0.34,
                }}
              />
              <Layer
                id={`duck-osrm-route-line-${kind}`}
                type="line"
                layout={{ 'line-join': 'round', 'line-cap': 'round' }}
                paint={{
                  'line-color': '#34d399',
                  'line-width': 4,
                  'line-opacity': 0.95,
                }}
              />
            </Source>
          )}

          {/* Marker Điểm A & B của tuyến đường OSRM */}
          {routeStart && (
            <Marker longitude={routeStart.lng} latitude={routeStart.lat} anchor="center">
              <div className="map-route-pin start" title="Điểm xuất phát A">
                A
              </div>
            </Marker>
          )}
          {routeEnd && (
            <Marker longitude={routeEnd.lng} latitude={routeEnd.lat} anchor="center">
              <div className="map-route-pin end" title="Điểm đích B">
                B
              </div>
            </Marker>
          )}

          {/* Marker Địa điểm quanh đây (Overpass / Photon POI) */}
          {pois.map((poi, idx) => {
            const meta = POI_CATEGORY_META[poi.category];
            const isSelected = selectedPoiId === poi.id;
            return (
              <Marker key={poi.id} longitude={poi.lng} latitude={poi.lat} anchor="bottom">
                <div
                  className="map-poi-wrap"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setSelectedPoiId(isSelected ? null : poi.id);
                  }}
                >
                  {isSelected && (
                    <div className="map-poi-popup" onClick={(ev) => ev.stopPropagation()}>
                      <div className="map-poi-popup-title">{poi.name}</div>
                      <div className="map-poi-popup-meta">
                        {meta.label} - {formatDistanceVi(poi.distanceM)}
                      </div>
                      <button
                        type="button"
                        className="map-poi-go-btn"
                        onClick={() => {
                          setSelectedPoiId(null);
                          const rect = getBodyBounds();
                          if (rect) {
                            onRouteToPoi(kind, poi, rect, viewState.zoom);
                          }
                        }}
                      >
                        <Route size={11} />
                        <span>Dẫn Vịt Tới</span>
                      </button>
                    </div>
                  )}
                  <div
                    className="map-poi-pin"
                    style={{ background: meta.color }}
                    title={`${poi.name} (${formatDistanceVi(poi.distanceM)})`}
                  >
                    {renderPoiIcon(poi.category)}
                  </div>
                  {(idx < 8 || isSelected) && kind !== 'globe' && (
                    <div className="map-poi-mini-label">
                      {poi.name} ({formatDistanceVi(poi.distanceM)})
                    </div>
                  )}
                </div>
              </Marker>
            );
          })}

          {/* Marker Cổng Đua Checkpoint trên đường phố */}
          {infiltration.race.active &&
            infiltration.race.checkpoints
              .filter((g) => !g.passed)
              .map((gate) => {
                const isNext = gate.id === infiltration.race.currentIdx + 1;
                return (
                  <Marker key={`cp-${gate.id}`} longitude={gate.lng} latitude={gate.lat} anchor="center">
                    <div
                      className={`map-cp-marker ${isNext ? 'is-next' : ''}`}
                      title={`Cổng Checkpoint #${gate.id}`}
                    >
                      {gate.id}
                    </div>
                  </Marker>
                );
              })}

          {/* Marker Arcade trên bản đồ 2D/3D để dễ nhìn tổng thể vị trí Sao, Power-up & Drone */}
          {infiltration.arcade.active &&
            kind !== 'fpv' &&
            infiltration.arcade.stars
              .filter((s) => !s.collected)
              .map((s) => (
                <Marker key={s.id} longitude={s.lng} latitude={s.lat} anchor="center">
                  <div className="map-arcade-star-dot" title="Ngôi sao kho báu (+100 x Combo)">
                    <Star size={11} fill="#facc15" color="#fef08a" />
                  </div>
                </Marker>
              ))}
          {infiltration.arcade.active &&
            kind !== 'fpv' &&
            infiltration.arcade.powerups
              .filter((p) => !p.collected)
              .map((p) => (
                <Marker key={p.id} longitude={p.lng} latitude={p.lat} anchor="center">
                  <div
                    className={`map-arcade-pw-dot pw-${p.kind}`}
                    title={
                      p.kind === 'magnet'
                        ? 'Nam Châm Hút Sao (9s)'
                        : p.kind === 'turbo'
                          ? 'Turbo X2 Tốc Độ (7s)'
                          : 'Đồng Hồ (+12 giây)'
                    }
                  >
                    {p.kind === 'magnet' ? 'M' : p.kind === 'turbo' ? 'T' : '+'}
                  </div>
                </Marker>
              ))}
          {infiltration.arcade.active &&
            infiltration.arcade.mode === 'escape' &&
            kind !== 'fpv' &&
            infiltration.arcade.drones.map((d) => (
              <Marker key={`dr-${d.id}`} longitude={d.lng} latitude={d.lat} anchor="center">
                <div
                  className={`map-arcade-drone-dot ${d.stunTimerSec > 0 ? 'stunned' : ''}`}
                  title={d.stunTimerSec > 0 ? 'Drone bị choáng!' : 'Drone Tuần Tra Đang Truy Đuổi'}
                >
                  <Radio size={11} />
                </div>
              </Marker>
            ))}

          {/* Marker Ngôi sao Kho Báu Mini-game */}
          {treasureActive &&
            treasures
              .filter((t) => !t.collected)
              .map((star) => (
                <Marker key={star.id} longitude={star.lng} latitude={star.lat} anchor="center">
                  <div className="map-treasure-star" title={star.label}>
                    <Star size={14} fill="#facc15" color="#fef08a" />
                  </div>
                </Marker>
              ))}

          {/* Marker vị trí người dùng */}
          <Marker longitude={userLocation.lng} latitude={userLocation.lat} anchor="center">
            <div
              className="map-user-pin"
              title={
                userLocation.label ||
                `Vị trí của bạn (${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)})`
              }
            >
              <div className="map-user-pin-core" />
            </div>
          </Marker>

          {/* Bóng chân tiếp đất (Globe) hoặc Con trỏ hướng Vịt đồng bộ (trên các Map còn lại) */}
          {infiltration.active &&
            duckGeo &&
            kind !== 'fpv' &&
            (!isDuckInsideThis || kind === 'globe') && (
              <Marker longitude={duckGeo.lng} latitude={duckGeo.lat} anchor="center">
                <div
                  className={isDuckInsideThis ? 'map-duck-ground-anchor' : 'map-duck-remote-marker'}
                  style={{
                    transform: `rotate(${Math.round(duckGeo.headingDeg - viewState.bearing)}deg)`,
                  }}
                  title="Vị trí thực tế của MicroDuck"
                >
                  <Navigation2
                    size={isDuckInsideThis ? 14 : 13}
                    color={isDuckInsideThis ? '#38bdf8' : '#fef08a'}
                    fill={isDuckInsideThis ? 'rgba(56, 189, 248, 0.45)' : 'rgba(250, 204, 21, 0.5)'}
                  />
                </div>
              </Marker>
            )}
        </Map>

        {/* HUD Buồng lái Góc Nhìn Thứ Nhất (FPV) */}
        {kind === 'fpv' && (
          <div className="map-fpv-hud">
            <div className="map-fpv-telemetry">
              <span>HDG {String(Math.round(((viewState.bearing % 360) + 360) % 360)).padStart(3, '0')}°</span>
              <span>|</span>
              <span>
                {syncedCamera?.speedKmh ? `${Math.round(syncedCamera.speedKmh)} km/h` : 'Đứng yên'}
              </span>
              {typeof syncedCamera?.remainingM === 'number' && syncedCamera.remainingM > 0 && (
                <>
                  <span>|</span>
                  <span style={{ color: '#34d399' }}>
                    Còn {formatDistanceVi(syncedCamera.remainingM)}
                  </span>
                </>
              )}
            </div>
            <div className="map-fpv-reticle">
              <Navigation2 size={18} color="#38bdf8" fill="rgba(56, 189, 248, 0.3)" />
            </div>
          </div>
        )}

        {/* Pill trạng thái góc trên-trái */}
        <div className="map-loc-pill">
          <MapPin size={11} color="#38bdf8" />
          <span>
            {routeMode
              ? !routeStart
                ? 'Dẫn đường: Click chọn Điểm A...'
                : 'Dẫn đường: Click chọn Điểm B...'
              : pinMode
                ? 'Click lên bản đồ để ghim...'
                : activeRoute
                  ? `Tuyến OSRM: ${formatDistanceVi(activeRoute.distanceM)}`
                  : userLocation.label || `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}`}
          </span>
          {activeRoute && (
            <button
              type="button"
              className="map-pill-clear-btn"
              title="Xóa tuyến đường"
              onClick={onClearRoute}
            >
              <X size={10} />
            </button>
          )}
        </div>

        {/* Bảng Duck City Arcade (Kho Báu Combo 60s / Trốn Drone 3D) */}
        {isDuckInsideThis && infiltration.arcade.mode !== 'none' && (
          <div className="map-arcade-hud" onMouseDown={(e) => e.stopPropagation()}>
            <div className="map-race-row">
              <span className="map-race-title">
                <Trophy size={11} />
                {infiltration.arcade.mode === 'treasure'
                  ? `KHO BÁU · ĐỢT ${infiltration.arcade.wave}`
                  : `TRỐN DRONE · ĐỢT ${infiltration.arcade.wave}`}
              </span>
              <span className="map-race-timer">{Math.round(infiltration.arcade.score)}đ</span>
              {infiltration.arcade.combo > 1 && (
                <span className="map-combo-pill">x{infiltration.arcade.combo} COMBO</span>
              )}
              {infiltration.arcade.mode === 'treasure' ? (
                <span className="map-race-best" style={{ color: infiltration.arcade.timeLeftSec < 12 ? '#f87171' : '#e2e8f0' }}>
                  {infiltration.arcade.timeLeftSec.toFixed(1)}s
                </span>
              ) : (
                <span className="map-hearts-row" title="Số mạng còn lại">
                  {Array.from({ length: infiltration.arcade.maxHearts }).map((_, idx) => (
                    <Heart
                      key={idx}
                      size={11}
                      fill={idx < infiltration.arcade.hearts ? '#ef4444' : 'none'}
                      color={idx < infiltration.arcade.hearts ? '#f87171' : '#64748b'}
                    />
                  ))}
                </span>
              )}
              {infiltration.arcade.magnetSec > 0 && (
                <span className="map-pw-active-pill pw-magnet">
                  NAM CHÂM {Math.ceil(infiltration.arcade.magnetSec)}s
                </span>
              )}
              {infiltration.arcade.turboSec > 0 && (
                <span className="map-pw-active-pill pw-turbo">
                  TURBO {Math.ceil(infiltration.arcade.turboSec)}s
                </span>
              )}
              {infiltration.arcade.active && infiltration.arcade.hasNearestTarget && (
                <span className="map-race-dist">
                  <Navigation2
                    size={11}
                    style={{
                      transform: `rotate(${Math.round(infiltration.arcade.nearestTargetBearingDeg - viewState.bearing)}deg)`,
                    }}
                  />
                  {formatDistanceVi(infiltration.arcade.nearestTargetDistM)}
                </span>
              )}
              {infiltration.arcade.finished && (
                <>
                  <span className="map-rank-pill">Hạng {infiltration.arcade.rank}</span>
                  <button
                    type="button"
                    className="map-hud-btn active"
                    style={{ padding: '2px 7px', fontSize: '10px' }}
                    onClick={() => {
                      const m = infiltration.arcade.mode;
                      if (m === 'treasure' || m === 'escape') {
                        startMapArcadeMode(m);
                      }
                    }}
                  >
                    Chơi lại
                  </button>
                </>
              )}
              <button
                type="button"
                className="map-pill-clear-btn"
                title="Thoát Arcade"
                onClick={() => stopMapArcadeMode()}
              >
                <X size={10} />
              </button>
            </div>
            {infiltration.arcade.statusBanner && (
              <div className="map-arcade-sub">{infiltration.arcade.statusBanner}</div>
            )}
          </div>
        )}

        {/* Bảng Đua Checkpoint 3D Real-time */}
        {isDuckInsideThis && (infiltration.race.active || infiltration.race.finished) && (
          <div className="map-race-banner" onMouseDown={(e) => e.stopPropagation()}>
            <div className="map-race-row">
              <span className="map-race-title">
                <Flag size={11} />
                {infiltration.race.finished
                  ? `HOÀN THÀNH · Hạng ${infiltration.race.rank || 'A'}`
                  : `CỔNG ${infiltration.race.currentIdx + 1}/${infiltration.race.checkpoints.length}`}
              </span>
              <span className="map-race-timer">{infiltration.race.elapsedSec.toFixed(1)}s</span>
              {infiltration.race.bestSec !== null && (
                <span className="map-race-best">Kỷ lục: {infiltration.race.bestSec.toFixed(1)}s</span>
              )}
              {!infiltration.race.finished && (
                <span className="map-race-dist">
                  <Navigation2
                    size={11}
                    style={{
                      transform: `rotate(${Math.round(infiltration.race.nextBearingDeg - viewState.bearing)}deg)`,
                    }}
                  />
                  {formatDistanceVi(infiltration.race.nextDistM)}
                </span>
              )}
              <button
                type="button"
                className="map-pill-clear-btn"
                title="Đóng đường đua"
                onClick={() => stopMapCheckpointRace()}
              >
                <X size={10} />
              </button>
            </div>
          </div>
        )}

        {/* Cụm Đồng Hồ Game Telemetry & Hướng dẫn phím khi Vịt nhập vai vào Map */}
        {isDuckInsideThis && (
          <div className="map-game-telemetry">
            <div className="map-telemetry-row">
              <span className="map-telemetry-stat speed">
                <Gauge size={11} />
                {Math.round(Math.abs(infiltration.speedMps || 0) * 3.6)} km/h
              </span>
              {infiltration.boostActive && <span className="map-turbo-pill">TURBO</span>}
              {infiltration.rollersActive && <span className="map-patin-pill">PATIN</span>}
              {infiltration.wallBlocked && (
                <span className="map-wall-pill">
                  <ShieldAlert size={10} />
                  Chạm tường
                </span>
              )}
              <span className="map-telemetry-stat">
                ALT {Math.round(Math.max(0, infiltration.altitudeM || 0))} m
              </span>
              <span className="map-telemetry-stat">
                HDG {String(Math.round(((infiltration.duckHeadingDeg % 360) + 360) % 360)).padStart(3, '0')}°
              </span>
              {treasureActive && (
                <span className="map-treasure-score">
                  <Star size={10} fill="#facc15" color="#fef08a" />
                  {collectedStars}/{treasures.length}
                </span>
              )}
            </div>
            <div className="map-telemetry-sub">
              {infiltration.controlMode === 'camera'
                ? 'WASD: Đi theo góc nhìn | Space: Nhảy leo mái | Q: Chiêu | R: Patin | F: Tìm Vịt | [/]: Xoay Cam'
                : 'W/S: Tiến-Lùi | A/D: Bẻ lái | Space: Nhảy | Q: Chiêu | R: Patin | Shift: Turbo'}
            </div>
          </div>
        )}

        {/* Thanh HUD điều khiển Vịt Xâm Nhập Bản Đồ */}
        {kind !== 'fpv' && (
          <div className="map-duck-hud" onMouseDown={(e) => e.stopPropagation()}>
            <div className="map-hud-group">
              <button
                type="button"
                className={`map-hud-btn ${isDuckInsideThis ? 'active' : ''}`}
                onClick={handleToggleDuckInfiltration}
              >
                {isDuckInsideThis ? <LogOut size={12} /> : <LogIn size={12} />}
                <span>{isDuckInsideThis ? 'Thoát Map' : 'Nhập Vai 3D'}</span>
              </button>
              {isDuckInsideThis && (
                <>
                  <div className="map-hud-seg" title="Chuyển nhanh robot chạy trên đường phố 3D">
                    {(['microduck', 'orion', 'jumper'] as MapRobotKind[]).map((rk) => (
                      <button
                        key={rk}
                        type="button"
                        className={`map-hud-seg-btn ${infiltration.activeRobot === rk ? 'active' : ''}`}
                        onClick={() => switchMapRobotCharacter(rk)}
                      >
                        {rk === 'microduck' ? 'Vịt' : rk === 'orion' ? 'Orion' : 'Cua'}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className={`map-hud-btn ${infiltration.controlMode === 'camera' ? 'active' : ''}`}
                    title="Chuyển kiểu điều khiển: Theo góc nhìn màn hình (dễ) hoặc Lái 3D (kiểu xe)"
                    onClick={() =>
                      setDuckMapControlMode(
                        infiltration.controlMode === 'camera' ? 'steer' : 'camera'
                      )
                    }
                  >
                    <Gamepad2 size={11} />
                    <span>{infiltration.controlMode === 'camera' ? 'WASD: Cam' : 'WASD: Lái'}</span>
                  </button>
                  <button
                    type="button"
                    className="map-hud-btn"
                    title="Đưa camera về ngay vị trí nhân vật (Phím F)"
                    onClick={() => focusCameraOnRobot()}
                  >
                    <Crosshair size={11} />
                    <span>Tìm (F)</span>
                  </button>
                  {kind === 'map3d' && (
                    <>
                      <button
                        type="button"
                        className="map-hud-btn"
                        title="Đổi cự ly góc nhìn: Gần / Vừa / Xa"
                        onClick={() => {
                          const next = (camPresetIdx + 1) % 3;
                          setCamPresetIdx(next);
                          focusCameraOnRobot(next);
                        }}
                      >
                        <Eye size={11} />
                        <span>{camPresetIdx === 0 ? 'Gần' : camPresetIdx === 1 ? 'Vừa' : 'Xa'}</span>
                      </button>
                      <button
                        type="button"
                        className="map-hud-btn"
                        title="Xoay góc nhìn 45 độ (Phím [ / ])"
                        onClick={() => {
                          window.dispatchEvent(
                            new CustomEvent('duck-map-rotate-camera', { detail: { deltaDeg: 45 } })
                          );
                        }}
                      >
                        <RotateCw size={11} />
                      </button>
                      <button
                        type="button"
                        className={`map-hud-btn ${infiltration.chaseCamera ? 'active' : ''}`}
                        title="Camera tự bám theo nhân vật khi di chuyển"
                        onClick={() => setDuckMapChaseCamera(!infiltration.chaseCamera)}
                      >
                        <Video size={11} />
                        <span>Bám</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className={`map-hud-btn ${infiltration.travelStyle !== 'walk' ? 'active' : ''}`}
                    title="Đổi kiểu di chuyển: Đi bộ / Bay Iron Man / Cưỡi Xe Tuần Lộc"
                    onClick={cycleTravelStyle}
                  >
                    {infiltration.travelStyle === 'ironman' ? (
                      <Rocket size={12} />
                    ) : infiltration.travelStyle === 'santa' ? (
                      <Gift size={12} />
                    ) : (
                      <Footprints size={12} />
                    )}
                    <span>{travelStyleLabel}</span>
                  </button>
                  <button
                    type="button"
                    className="map-hud-btn"
                    title="Biểu diễn kỹ năng ONNX giữa phố (Phím Q)"
                    onClick={() => triggerMapStreetSkill()}
                  >
                    <Sparkles size={11} />
                    <span>Chiêu (Q)</span>
                  </button>
                  {infiltration.activeRobot === 'microduck' && (
                    <button
                      type="button"
                      className={`map-hud-btn ${infiltration.rollersActive ? 'active' : ''}`}
                      title="Bật/Tắt Bánh Xe Patin tăng tốc +45% (Phím R)"
                      onClick={() => void toggleMapRollersBoost()}
                    >
                      <Zap size={11} />
                      <span>Patin</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="map-hud-btn"
                    title={
                      infiltration.travelStyle === 'walk'
                        ? 'Nhảy cao / leo lên nóc tòa nhà thấp (Phím Space)'
                        : 'Bay vọt lên trên nóc tòa nhà (Phím Space / E)'
                    }
                    onClick={() => triggerDuckMapJump()}
                  >
                    <ArrowUpFromLine size={11} />
                    <span>{infiltration.travelStyle === 'walk' ? 'Nhảy' : 'Bay'}</span>
                  </button>
                  {infiltration.travelStyle !== 'walk' && infiltration.altitudeM > 16 && (
                    <button
                      type="button"
                      className="map-hud-btn"
                      title="Hạ độ cao xuống mặt phố (Phím C)"
                      onClick={() => adjustDuckFlightAltitude(-1, 0.45)}
                    >
                      <ArrowDownToLine size={11} />
                      <span>Hạ</span>
                    </button>
                  )}
                  {!infiltration.onnxActive && (
                    <button
                      type="button"
                      className="map-hud-btn"
                      title="Chuyển sang MicroDuck MuJoCo ONNX 3D thật ngay trong bản đồ"
                      onClick={() => activateMicroDuckOnnxForMap()}
                    >
                      <Cpu size={11} />
                      <span>Bật ONNX</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={`map-hud-btn ${infiltration.wallCollisionEnabled ? 'active' : ''}`}
                    title="Chống đi xuyên tường tòa nhà 3D (Circle-vs-Polygon + lách góc nhà)"
                    onClick={() => setDuckMapWallCollision(!infiltration.wallCollisionEnabled)}
                  >
                    <ShieldCheck size={11} />
                    <span>{infiltration.wallCollisionEnabled ? 'Tường' : 'Xuyên'}</span>
                  </button>
                  <button
                    type="button"
                    className={`map-hud-btn ${infiltration.autoRoamInMap ? 'active' : ''}`}
                    title="Tự dạo quanh phố và tự lách tòa nhà"
                    onClick={() => setDuckMapAutoRoam(!infiltration.autoRoamInMap)}
                  >
                    <Navigation size={11} />
                    <span>Tự dạo</span>
                  </button>
                </>
              )}
            </div>

            {isDuckInsideThis && (
              <div className="map-hud-group">
                <button
                  type="button"
                  className={`map-hud-btn ${infiltration.autoScaleByZoom ? 'active' : ''}`}
                  title="Tự phóng to/thu nhỏ Vịt theo mức Zoom"
                  onClick={() => setDuckMapAutoScale(!infiltration.autoScaleByZoom)}
                >
                  <span>Zoom Auto</span>
                </button>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10px' }}>
                  <span>Cỡ:</span>
                  <input
                    type="range"
                    min={0.3}
                    max={1.6}
                    step={0.05}
                    value={
                      infiltration.autoScaleByZoom
                        ? Number(Math.max(0.3, Math.min(1.45, 0.28 + (viewState.zoom - 11.5) * 0.072)).toFixed(2))
                        : infiltration.manualScale
                    }
                    onChange={(e) => setDuckMapScale(Number(e.target.value))}
                    style={{ width: '52px' }}
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {/* Tay cầm co giãn cửa sổ */}
        <div className="map-resize-handle" onMouseDown={startResize} />
      </div>
    </div>
  );
};
