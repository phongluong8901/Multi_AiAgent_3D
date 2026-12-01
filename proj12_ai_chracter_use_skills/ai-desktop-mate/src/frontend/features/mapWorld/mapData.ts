import type {
  CarmenGeojsonFeature,
  MaplibreGeocoderApi,
  MaplibreGeocoderApiConfig,
  MaplibreGeocoderFeatureResults,
} from '@maplibre/maplibre-gl-geocoder';
import type { StyleSpecification } from 'maplibre-gl';

export interface LngLatPoint {
  lng: number;
  lat: number;
  label?: string;
  source?: 'gps' | 'ip' | 'manual' | 'search' | 'default';
}

export interface ScatterItem {
  id: string;
  name: string;
  position: [number, number];
  score: number;
  elevation: number;
  category: string;
}

export interface ArcFlowItem {
  id: string;
  name: string;
  from: [number, number];
  to: [number, number];
  flow: number;
}

export interface HexDensityItem {
  position: [number, number];
  weight: number;
}

export interface TripPathItem {
  id: string;
  name: string;
  path: [number, number][];
  timestamps: number[];
  color: [number, number, number];
}

export interface GeoJsonPolygonFeature {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: {
    type: 'Polygon';
    coordinates: number[][][];
  };
}

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: GeoJsonPolygonFeature[];
}

export interface MapDatasetBundle {
  center: [number, number];
  scatter: ScatterItem[];
  arcs: ArcFlowItem[];
  heatmapPoints: HexDensityItem[];
  geojson: GeoJsonFeatureCollection;
  trips: TripPathItem[];
}

export type MapBaseStyleId = 'dark_matter' | 'satellite' | 'fiord' | 'liberty';

const SATELLITE_STYLE_SPEC: StyleSpecification = {
  version: 8,
  sources: {
    'esri-satellite': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Tiles © Esri World Imagery',
    },
  },
  layers: [
    {
      id: 'esri-satellite-base',
      type: 'raster',
      source: 'esri-satellite',
      minzoom: 0,
      maxzoom: 22,
    },
  ],
};

export const MAP_BASE_STYLES: Record<
  MapBaseStyleId,
  { id: MapBaseStyleId; label: string; style: string | StyleSpecification; dark: boolean }
> = {
  dark_matter: {
    id: 'dark_matter',
    label: 'Dark Matter (Tối)',
    style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
    dark: true,
  },
  satellite: {
    id: 'satellite',
    label: 'Vệ Tinh Thực Tế (Esri)',
    style: SATELLITE_STYLE_SPEC,
    dark: true,
  },
  fiord: {
    id: 'fiord',
    label: 'Fiord (Xanh Đêm)',
    style: 'https://tiles.openfreemap.org/styles/fiord',
    dark: true,
  },
  liberty: {
    id: 'liberty',
    label: 'Liberty (Ban Ngày)',
    style: 'https://tiles.openfreemap.org/styles/liberty',
    dark: false,
  },
};

export const DEFAULT_USER_LOCATION: LngLatPoint = {
  lng: 105.8542,
  lat: 21.0285,
  label: 'Hà Nội, Việt Nam',
  source: 'default',
};

const WORLD_HUBS: Array<{ name: string; lng: number; lat: number; flow: number }> = [
  { name: 'TP. Hồ Chí Minh', lng: 106.6601, lat: 10.7626, flow: 92 },
  { name: 'Đà Nẵng', lng: 108.2022, lat: 16.0544, flow: 76 },
  { name: 'Tokyo', lng: 139.6917, lat: 35.6895, flow: 96 },
  { name: 'Singapore', lng: 103.8198, lat: 1.3521, flow: 88 },
  { name: 'Seoul', lng: 126.978, lat: 37.5665, flow: 81 },
  { name: 'San Francisco', lng: -122.4194, lat: 37.7749, flow: 84 },
  { name: 'London', lng: -0.1276, lat: 51.5072, flow: 79 },
  { name: 'Sydney', lng: 151.2093, lat: -33.8688, flow: 68 },
];

function seededNoise(i: number, salt: number): number {
  const x = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Sinh toàn bộ dữ liệu Deck.gl xung quanh vị trí của người dùng */
export function buildDatasetAround(lng: number, lat: number, isGlobe = false): MapDatasetBundle {
  const scatter: ScatterItem[] = [];
  for (let i = 0; i < 40; i++) {
    const angle = (i / 40) * Math.PI * 2 + seededNoise(i, 1) * 0.4;
    const rad = (isGlobe ? 1.8 : 0.004) + seededNoise(i, 2) * (isGlobe ? 16 : 0.022);
    const pLng = lng + Math.cos(angle) * rad * 1.1;
    const pLat = lat + Math.sin(angle) * rad;
    const score = Number((0.12 + seededNoise(i, 3) * 0.88).toFixed(2));
    scatter.push({
      id: `pt-${i}`,
      name: `Điểm Quan Trắc #${i + 1}`,
      position: [pLng, pLat],
      score,
      elevation: 40 + score * (isGlobe ? 180000 : 280),
      category: score > 0.7 ? 'Trọng điểm' : score > 0.4 ? 'Trung bình' : 'Cơ sở',
    });
  }

  const arcs: ArcFlowItem[] = [];
  if (isGlobe) {
    WORLD_HUBS.forEach((hub, idx) => {
      arcs.push({
        id: `hub-${idx}`,
        name: `Tuyến kết nối -> ${hub.name}`,
        from: [lng, lat],
        to: [hub.lng, hub.lat],
        flow: hub.flow,
      });
    });
  } else {
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + seededNoise(i, 7) * 0.25;
      const dist = 0.006 + seededNoise(i, 8) * 0.024;
      const flow = Math.round(52 + seededNoise(i, 9) * 48);
      arcs.push({
        id: `arc-${i}`,
        name: `Luồng kết nối #${i + 1}`,
        from: [lng, lat],
        to: [lng + Math.cos(ang) * dist * 1.15, lat + Math.sin(ang) * dist],
        flow,
      });
    }
  }

  const heatmapPoints: HexDensityItem[] = [];
  for (let i = 0; i < 140; i++) {
    const clusterAngle = (i % 5) * ((Math.PI * 2) / 5);
    const baseDist = isGlobe ? 4.5 : 0.008;
    const cx = lng + Math.cos(clusterAngle) * baseDist;
    const cy = lat + Math.sin(clusterAngle) * baseDist;
    const jitter = (isGlobe ? 2.8 : 0.006) * (0.2 + seededNoise(i, 14));
    const ja = seededNoise(i, 15) * Math.PI * 2;
    heatmapPoints.push({
      position: [cx + Math.cos(ja) * jitter, cy + Math.sin(ja) * jitter],
      weight: 0.4 + seededNoise(i, 16) * 0.6,
    });
  }

  const zoneSize = isGlobe ? 1.4 : 0.0038;
  const makeZone = (dx: number, dy: number, name: string, height: number): GeoJsonPolygonFeature => ({
    type: 'Feature',
    properties: { name, height },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [lng + dx - zoneSize, lat + dy - zoneSize * 0.8],
          [lng + dx + zoneSize, lat + dy - zoneSize * 0.8],
          [lng + dx + zoneSize * 1.1, lat + dy + zoneSize * 0.8],
          [lng + dx - zoneSize * 0.9, lat + dy + zoneSize * 0.9],
          [lng + dx - zoneSize, lat + dy - zoneSize * 0.8],
        ],
      ],
    },
  });

  const geojson: GeoJsonFeatureCollection = {
    type: 'FeatureCollection',
    features: [
      makeZone(-zoneSize * 1.6, zoneSize * 0.9, 'Khu Vực Trung Tâm A', isGlobe ? 95000 : 135),
      makeZone(zoneSize * 1.8, -zoneSize * 0.7, 'Khu Vực Thương Mại B', isGlobe ? 140000 : 185),
      makeZone(zoneSize * 0.2, zoneSize * 2.1, 'Khu Công Nghệ C', isGlobe ? 110000 : 150),
    ],
  };

  const trips: TripPathItem[] = [];
  const palette: [number, number, number][] = [
    [56, 189, 248],
    [251, 191, 36],
    [52, 211, 153],
    [244, 114, 182],
  ];
  for (let i = 0; i < 10; i++) {
    const baseAng = (i / 10) * Math.PI * 2;
    const stepR = isGlobe ? 1.6 : 0.0036;
    const path: [number, number][] = [];
    const timestamps: number[] = [];
    for (let k = 0; k < 6; k++) {
      const a = baseAng + k * 0.28;
      const r = stepR * (k + 0.5);
      path.push([lng + Math.cos(a) * r * 1.15, lat + Math.sin(a) * r]);
      timestamps.push(k * 20);
    }
    trips.push({
      id: `trip-${i}`,
      name: `Hành trình #${i + 1}`,
      path,
      timestamps,
      color: palette[i % palette.length],
    });
  }

  return { center: [lng, lat], scatter, arcs, heatmapPoints, geojson, trips };
}

/** Định vị người dùng tự động qua GPS trình duyệt hoặc IP công cộng */
export async function detectUserLocation(): Promise<LngLatPoint> {
  if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 4200,
          maximumAge: 60000,
        });
      });
      if (
        Number.isFinite(pos.coords.longitude) &&
        Number.isFinite(pos.coords.latitude)
      ) {
        return {
          lng: pos.coords.longitude,
          lat: pos.coords.latitude,
          label: `GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
          source: 'gps',
        };
      }
    } catch {
      // fallback IP
    }
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const resp = await fetch('https://ipwho.is/', { signal: controller.signal });
    window.clearTimeout(timer);
    if (resp.ok) {
      const data = (await resp.json()) as {
        success?: boolean;
        longitude?: number;
        latitude?: number;
        city?: string;
        country?: string;
      };
      if (
        data.success !== false &&
        typeof data.longitude === 'number' &&
        typeof data.latitude === 'number'
      ) {
        return {
          lng: data.longitude,
          lat: data.latitude,
          label: [data.city, data.country].filter(Boolean).join(', ') || 'Vị trí theo IP',
          source: 'ip',
        };
      }
    }
  } catch {
    // fallback default
  }

  return { ...DEFAULT_USER_LOCATION };
}

/** Bộ điều phối Nominatim miễn phí cho @maplibre/maplibre-gl-geocoder */
export const nominatimGeocoderApi: MaplibreGeocoderApi = {
  forwardGeocode: async (
    config: MaplibreGeocoderApiConfig
  ): Promise<MaplibreGeocoderFeatureResults> => {
    const features: CarmenGeojsonFeature[] = [];
    try {
      const q = encodeURIComponent(String(config.query || '').trim());
      if (!q) return { type: 'FeatureCollection', features };
      const limit = Number(config.limit) || 6;
      const url = `https://nominatim.openstreetmap.org/search?q=${q}&format=geojson&polygon_geojson=0&addressdetails=1&limit=${limit}`;
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) return { type: 'FeatureCollection', features };
      const geojson = (await response.json()) as {
        features?: Array<{
          id?: string | number;
          geometry?: { coordinates?: [number, number] };
          bbox?: [number, number, number, number];
          properties?: { display_name?: string };
        }>;
      };
      for (const f of geojson.features || []) {
        const coords = f.geometry?.coordinates;
        if (!coords || coords.length < 2) continue;
        const text =
          f.properties?.display_name || `${coords[1].toFixed(4)}, ${coords[0].toFixed(4)}`;
        features.push({
          type: 'Feature',
          id: f.id,
          geometry: { type: 'Point', coordinates: coords },
          place_name: text,
          properties: f.properties || {},
          text,
          place_type: ['place'],
          center: coords,
          bbox: f.bbox,
        });
      }
    } catch {
      // ignore network timeout
    }
    return { type: 'FeatureCollection', features };
  },
};

export type DuckTravelStyle = 'walk' | 'ironman' | 'santa';

export interface OsrmRouteResult {
  coordinates: [number, number][];
  distanceM: number;
  durationSec: number;
  from: LngLatPoint;
  to: LngLatPoint;
  fallback?: boolean;
}

export type PoiCategory = 'cafe' | 'restaurant' | 'fuel' | 'atm';

export interface PoiItem {
  id: string;
  name: string;
  category: PoiCategory;
  lng: number;
  lat: number;
  distanceM: number;
  address?: string;
}

export interface TreasureStarItem {
  id: string;
  lng: number;
  lat: number;
  collected: boolean;
  label: string;
}

export const POI_CATEGORY_META: Record<
  PoiCategory,
  {
    id: PoiCategory;
    label: string;
    color: string;
    overpassFilter: string;
    searchQueries: string[];
  }
> = {
  cafe: {
    id: 'cafe',
    label: 'Quán Cafe',
    color: '#f59e0b',
    overpassFilter: '["amenity"="cafe"]',
    searchQueries: ['cafe', 'coffee', 'cà phê'],
  },
  restaurant: {
    id: 'restaurant',
    label: 'Quán Ăn',
    color: '#ef4444',
    overpassFilter: '["amenity"~"^(restaurant|fast_food|food_court|cafe)$"]',
    searchQueries: ['quán ăn', 'restaurant', 'phở'],
  },
  fuel: {
    id: 'fuel',
    label: 'Cây Xăng',
    color: '#22c55e',
    overpassFilter: '["amenity"="fuel"]',
    searchQueries: ['cây xăng', 'petrolimex', 'fuel'],
  },
  atm: {
    id: 'atm',
    label: 'ATM / Ngân Hàng',
    color: '#38bdf8',
    overpassFilter: '["amenity"~"^(atm|bank)$"]',
    searchQueries: ['atm', 'ngân hàng', 'bank'],
  },
};

export function haversineDistanceMeters(
  lng1: number,
  lat1: number,
  lng2: number,
  lat2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceVi(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '--';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatDurationVi(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  const totalSec = Math.round(seconds);
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs > 0 ? `${mins}p${secs}s` : `${mins}p`;
}

/** Tính góc hướng di chuyển (0 = Bắc, 90 = Đông, 180 = Nam, 270 = Tây) cho camera góc nhìn thứ nhất */
export function computeBearingDeg(
  lng1: number,
  lat1: number,
  lng2: number,
  lat2: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Nội suy góc mượt theo cung ngắn nhất (tránh xoay giật 360 độ khi rẽ ngã tư) */
export function lerpAngleDeg(current: number, target: number, alpha: number): number {
  const diff = ((((target - current) % 360) + 540) % 360) - 180;
  return (current + diff * Math.max(0, Math.min(1, alpha)) + 360) % 360;
}

/** Dẫn đường thực tế dọc trục phố qua OSRM miễn phí (có fallback nội suy mượt nếu offline) */
export async function fetchOsrmStreetRoute(
  from: LngLatPoint,
  to: LngLatPoint
): Promise<OsrmRouteResult> {
  const url = `https://router.project-osrm.org/route/v1/foot/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    window.clearTimeout(timer);
    if (resp.ok) {
      const json = (await resp.json()) as {
        routes?: Array<{
          distance?: number;
          duration?: number;
          geometry?: { coordinates?: [number, number][] };
        }>;
      };
      const best = json.routes?.[0];
      const coords = best?.geometry?.coordinates;
      if (coords && coords.length >= 2) {
        return {
          coordinates: coords,
          distanceM: Number(best.distance) || haversineDistanceMeters(from.lng, from.lat, to.lng, to.lat),
          durationSec: Number(best.duration) || 60,
          from,
          to,
          fallback: false,
        };
      }
    }
  } catch {
    // fallback below
  }

  const steps = 24;
  const coordinates: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    coordinates.push([from.lng + (to.lng - from.lng) * t, from.lat + (to.lat - from.lat) * t]);
  }
  const distanceM = haversineDistanceMeters(from.lng, from.lat, to.lng, to.lat);
  return {
    coordinates,
    distanceM,
    durationSec: Math.max(15, distanceM / 1.4),
    from,
    to,
    fallback: true,
  };
}

async function fetchOverpassBatch(
  lng: number,
  lat: number,
  category: PoiCategory,
  radiusM: number
): Promise<PoiItem[]> {
  const meta = POI_CATEGORY_META[category];
  const query = `[out:json][timeout:10];nwr${meta.overpassFilter}(around:${radiusM},${lat},${lng});out center 35;`;
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];

  for (const endpoint of endpoints) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 5500);
      const resp = await fetch(`${endpoint}?data=${encodeURIComponent(query)}`, {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      window.clearTimeout(timer);
      if (!resp.ok) continue;

      const data = (await resp.json()) as {
        elements?: Array<{
          id: number;
          type: string;
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string>;
        }>;
      };
      const items: PoiItem[] = [];
      for (const el of data.elements || []) {
        const pLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
        const pLng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
        if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;
        const tags = el.tags || {};
        const name = tags.name || tags.brand || tags.operator || `${meta.label} #${el.id % 1000}`;
        const address = [tags['addr:housenumber'], tags['addr:street'], tags['addr:district']]
          .filter(Boolean)
          .join(' ');
        items.push({
          id: `ovp-${el.type}-${el.id}`,
          name,
          category,
          lng: pLng,
          lat: pLat,
          distanceM: haversineDistanceMeters(lng, lat, pLng, pLat),
          address: address || undefined,
        });
      }
      if (items.length > 0) return items;
    } catch {
      // try next mirror
    }
  }
  return [];
}

async function fetchPhotonBatch(
  lng: number,
  lat: number,
  category: PoiCategory,
  maxRadiusM: number
): Promise<PoiItem[]> {
  const meta = POI_CATEGORY_META[category];
  const collected: PoiItem[] = [];
  const capRadius = Math.max(maxRadiusM, 5000);

  await Promise.all(
    meta.searchQueries.slice(0, 2).map(async (q) => {
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 5000);
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${lat}&lon=${lng}&limit=16`;
        const resp = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        window.clearTimeout(timer);
        if (!resp.ok) return;

        const data = (await resp.json()) as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: {
              osm_id?: number;
              osm_type?: string;
              name?: string;
              street?: string;
              housenumber?: string;
              district?: string;
            };
          }>;
        };
        for (const f of data.features || []) {
          const coords = f.geometry?.coordinates;
          if (!coords || coords.length < 2) continue;
          const pLng = Number(coords[0]);
          const pLat = Number(coords[1]);
          if (!Number.isFinite(pLng) || !Number.isFinite(pLat)) continue;
          const dist = haversineDistanceMeters(lng, lat, pLng, pLat);
          if (dist > capRadius) continue;
          const props = f.properties || {};
          const name = props.name || `${meta.label} (${q})`;
          const addr = [props.housenumber, props.street, props.district].filter(Boolean).join(' ');
          collected.push({
            id: `pht-${props.osm_type || 'n'}-${props.osm_id || `${pLng.toFixed(5)}-${pLat.toFixed(5)}`}`,
            name,
            category,
            lng: pLng,
            lat: pLat,
            distanceM: dist,
            address: addr || undefined,
          });
        }
      } catch {
        // ignore photon timeout
      }
    })
  );
  return collected;
}

async function fetchNominatimBatch(
  lng: number,
  lat: number,
  category: PoiCategory,
  radiusM: number
): Promise<PoiItem[]> {
  const meta = POI_CATEGORY_META[category];
  const dLat = Math.max(0.025, radiusM / 111320);
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dLng = Math.max(0.025, radiusM / (111320 * cosLat));
  const viewbox = `${(lng - dLng).toFixed(5)},${(lat + dLat).toFixed(5)},${(lng + dLng).toFixed(5)},${(lat - dLat).toFixed(5)}`;
  const items: PoiItem[] = [];

  for (const q of meta.searchQueries.slice(0, 2)) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 5500);
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&viewbox=${viewbox}&bounded=1&limit=15`;
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      window.clearTimeout(timer);
      if (!resp.ok) continue;

      const list = (await resp.json()) as Array<{
        place_id?: number;
        lat?: string;
        lon?: string;
        name?: string;
        display_name?: string;
      }>;
      for (const row of list || []) {
        const pLat = Number(row.lat);
        const pLng = Number(row.lon);
        if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
        const dist = haversineDistanceMeters(lng, lat, pLng, pLat);
        if (dist > Math.max(radiusM, 5500)) continue;
        const title = row.name || (row.display_name ? row.display_name.split(',')[0] : meta.label);
        items.push({
          id: `nom-${row.place_id || `${pLng.toFixed(5)}-${pLat.toFixed(5)}`}`,
          name: title,
          category,
          lng: pLng,
          lat: pLat,
          distanceM: dist,
        });
      }
      if (items.length >= 6) break;
    } catch {
      // ignore timeout
    }
  }
  return items;
}

/** Quét POI thực tế xung quanh tọa độ hiện tại (Overpass + Photon song song, dự phòng Nominatim) */
export async function fetchNearbyPoisOverpass(
  lng: number,
  lat: number,
  category: PoiCategory,
  radiusM = 3500
): Promise<PoiItem[]> {
  const [overpassItems, photonItems] = await Promise.all([
    fetchOverpassBatch(lng, lat, category, radiusM),
    fetchPhotonBatch(lng, lat, category, radiusM),
  ]);

  let combined = [...overpassItems, ...photonItems];
  if (combined.length < 3) {
    const nominatimItems = await fetchNominatimBatch(lng, lat, category, Math.max(radiusM, 4500));
    combined = combined.concat(nominatimItems);
  }

  // Gộp & loại bỏ điểm trùng lặp trong bán kính 35m
  combined.sort((a, b) => a.distanceM - b.distanceM);
  const deduped: PoiItem[] = [];
  for (const item of combined) {
    const normName = item.name.trim().toLowerCase();
    const isDup = deduped.some((existing) => {
      const sameSpot = haversineDistanceMeters(existing.lng, existing.lat, item.lng, item.lat) <= 35;
      if (!sameSpot) return false;
      const exName = existing.name.trim().toLowerCase();
      return exName === normName || exName.includes(normName) || normName.includes(exName);
    });
    if (!isDup) {
      deduped.push(item);
    }
    if (deduped.length >= 20) break;
  }
  return deduped;
}

/** Rải các ngôi sao / kho báu ngẫu nhiên quanh khu vực hiện tại để Vịt dạo phố nhặt điểm */
export function spawnTreasureStarsAround(
  lng: number,
  lat: number,
  count = 8
): TreasureStarItem[] {
  const stars: TreasureStarItem[] = [];
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
    // Bán kính 110m - 460m xung quanh vị trí hiện tại
    const distM = 110 + Math.random() * 350;
    const dLat = (Math.sin(angle) * distM) / 111320;
    const dLng = (Math.cos(angle) * distM) / (111320 * cosLat);
    stars.push({
      id: `star-${Date.now()}-${i}`,
      lng: lng + dLng,
      lat: lat + dLat,
      collected: false,
      label: `Kho Báu #${i + 1}`,
    });
  }
  return stars;
}

export type MapAtmosphereTheme = 'cyber_night' | 'sunset_gold' | 'day_clear';

export const MAP_ATMOSPHERE_THEMES: Record<
  MapAtmosphereTheme,
  {
    id: MapAtmosphereTheme;
    label: string;
    skyColor: string;
    horizonColor: string;
    fogColor: string;
    buildingStops: [number, string, number, string, number, string, number, string];
  }
> = {
  cyber_night: {
    id: 'cyber_night',
    label: 'Đêm Cyberpunk',
    skyColor: '#050816',
    horizonColor: '#1e1b4b',
    fogColor: '#020617',
    buildingStops: [0, '#1e293b', 22, '#334155', 55, '#2563eb', 115, '#a855f7'],
  },
  sunset_gold: {
    id: 'sunset_gold',
    label: 'Hoàng Hôn Vàng',
    skyColor: '#1c1917',
    horizonColor: '#9a3412',
    fogColor: '#292524',
    buildingStops: [0, '#292524', 22, '#57534e', 55, '#d97706', 115, '#fbbf24'],
  },
  day_clear: {
    id: 'day_clear',
    label: 'Trời Quang 3D',
    skyColor: '#0c4a6e',
    horizonColor: '#38bdf8',
    fogColor: '#0f172a',
    buildingStops: [0, '#334155', 22, '#475569', 55, '#64748b', 115, '#38bdf8'],
  },
};

export interface FamousGameZone {
  id: string;
  label: string;
  lng: number;
  lat: number;
  zoom: number;
}

export const FAMOUS_GAME_ZONES: FamousGameZone[] = [
  { id: 'hn_lotte', label: 'Hà Nội - Lotte / Ba Đình', lng: 105.8123, lat: 21.0321, zoom: 16.5 },
  { id: 'hn_hoankiem', label: 'Hà Nội - Hồ Gươm', lng: 105.8525, lat: 21.0287, zoom: 16.5 },
  { id: 'hcm_q1', label: 'TP.HCM - Quận 1 / Bitexco', lng: 106.7042, lat: 10.7716, zoom: 16.6 },
  { id: 'hcm_lm81', label: 'TP.HCM - Landmark 81', lng: 106.7218, lat: 10.795, zoom: 16.5 },
  { id: 'dn_dragon', label: 'Đà Nẵng - Cầu Rồng', lng: 108.227, lat: 16.0611, zoom: 16.4 },
  { id: 'tokyo_shinjuku', label: 'Tokyo - Shinjuku 3D', lng: 139.6917, lat: 35.6895, zoom: 16.6 },
  { id: 'nyc_midtown', label: 'New York - Manhattan 3D', lng: -73.9855, lat: 40.758, zoom: 16.5 },
  { id: 'paris_defense', label: 'Paris - La Défense 3D', lng: 2.2381, lat: 48.8919, zoom: 16.4 },
];
