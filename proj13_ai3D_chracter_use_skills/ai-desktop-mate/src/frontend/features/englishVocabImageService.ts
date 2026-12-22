import { invoke } from '@tauri-apps/api/core';
import { EnglishVocabItem } from '../../core/types';
import { lookupCuratedVisualScenes } from './englishGrammar/vocabVisualScenes';

export interface EnglishVocabImage {
  url: string;
  thumb_url: string;
  source: string;
  caption: string;
  attribution: string;
  isCustom?: boolean;
  isOfflineSvg?: boolean;
}

export interface VocabImagePackStatus {
  cached_count: number;
  total_count: number;
  disk_files_count: number;
}

export interface VocabImagePackResult {
  total_requested: number;
  already_cached: number;
  newly_downloaded: number;
  failed: number;
  total_on_disk: number;
}

interface PersistedImgEntry {
  ts: number;
  items: EnglishVocabImage[];
}

const IMG_CACHE_STORAGE_KEY = 'mate_eng_img_cache_v3';
const CUSTOM_IMG_STORAGE_KEY = 'mate_eng_custom_img_v1';
const IMG_INDEX_STORAGE_KEY = 'mate_eng_img_idx_v1';
const IMG_ENABLED_STORAGE_KEY = 'mate_eng_img_enabled_v1';
const MAX_CACHED_WORDS = 220;
const MAX_CUSTOM_IMAGES = 60;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const ramCache = new Map<string, PersistedImgEntry>();
const inFlightMap = new Map<string, Promise<EnglishVocabImage[]>>();
let storageHydrated = false;
let customImgMap: Record<string, string> = {};
let selectedIdxMap: Record<string, number> = {};

function normalizeKey(word: string): string {
  return (word || '').trim().toLowerCase();
}

function hydrateStorageOnce() {
  if (storageHydrated) return;
  storageHydrated = true;
  try {
    const rawCache = window.localStorage.getItem(IMG_CACHE_STORAGE_KEY);
    if (rawCache) {
      const parsed = JSON.parse(rawCache) as Record<string, PersistedImgEntry>;
      const now = Date.now();
      for (const [k, entry] of Object.entries(parsed)) {
        if (entry && Array.isArray(entry.items) && now - entry.ts < CACHE_TTL_MS) {
          ramCache.set(k, entry);
        }
      }
    }
  } catch {
    // ignore corrupted cache
  }
  try {
    const rawCustom = window.localStorage.getItem(CUSTOM_IMG_STORAGE_KEY);
    if (rawCustom) {
      const parsed = JSON.parse(rawCustom) as Record<string, string>;
      if (parsed && typeof parsed === 'object') customImgMap = parsed;
    }
  } catch {
    customImgMap = {};
  }
  try {
    const rawIdx = window.localStorage.getItem(IMG_INDEX_STORAGE_KEY);
    if (rawIdx) {
      const parsed = JSON.parse(rawIdx) as Record<string, number>;
      if (parsed && typeof parsed === 'object') selectedIdxMap = parsed;
    }
  } catch {
    selectedIdxMap = {};
  }
}

function persistImgCache() {
  try {
    // Only persist lightweight HTTP URLs to localStorage; local disk cache in Rust handles binary images.
    const entries = Array.from(ramCache.entries())
      .filter(([, v]) => v.items.every((im) => !im.thumb_url.startsWith('data:image/')))
      .sort((a, b) => b[1].ts - a[1].ts)
      .slice(0, MAX_CACHED_WORDS);
    const obj: Record<string, PersistedImgEntry> = {};
    for (const [k, v] of entries) obj[k] = v;
    window.localStorage.setItem(IMG_CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // storage quota exceeded - keep RAM cache only
  }
}

function persistCustomMap() {
  try {
    const keys = Object.keys(customImgMap);
    if (keys.length > MAX_CUSTOM_IMAGES) {
      for (const oldKey of keys.slice(0, keys.length - MAX_CUSTOM_IMAGES)) {
        delete customImgMap[oldKey];
      }
    }
    window.localStorage.setItem(CUSTOM_IMG_STORAGE_KEY, JSON.stringify(customImgMap));
  } catch {
    // ignore quota error
  }
}

function persistIndexMap() {
  try {
    window.localStorage.setItem(IMG_INDEX_STORAGE_KEY, JSON.stringify(selectedIdxMap));
  } catch {
    // ignore
  }
}

export function isVocabImagesEnabled(): boolean {
  try {
    const v = window.localStorage.getItem(IMG_ENABLED_STORAGE_KEY);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}

export function setVocabImagesEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(IMG_ENABLED_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getCustomVocabImage(word: string): string | null {
  hydrateStorageOnce();
  const k = normalizeKey(word);
  return k && customImgMap[k] ? customImgMap[k] : null;
}

export function removeCustomVocabImage(word: string): void {
  hydrateStorageOnce();
  const k = normalizeKey(word);
  if (k && customImgMap[k]) {
    delete customImgMap[k];
    persistCustomMap();
  }
}

export async function saveCustomVocabImageFile(word: string, file: File): Promise<string> {
  hydrateStorageOnce();
  const k = normalizeKey(word);
  if (!k) throw new Error('Thiếu từ vựng');

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Không đọc được ảnh'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 320) * scale));
        const h = Math.max(1, Math.round((img.height || 240) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(src);
        }
      };
      img.onerror = () => resolve(src);
      img.src = src;
    };
    reader.onerror = () => reject(new Error('Lỗi đọc tệp ảnh'));
    reader.readAsDataURL(file);
  });

  customImgMap[k] = dataUrl;
  persistCustomMap();
  return dataUrl;
}

export function getSelectedImageIndex(word: string, total: number): number {
  hydrateStorageOnce();
  if (total <= 1) return 0;
  const k = normalizeKey(word);
  const raw = selectedIdxMap[k] ?? 0;
  return ((raw % total) + total) % total;
}

export function cycleVocabImageIndex(word: string, total: number): number {
  hydrateStorageOnce();
  if (total <= 1) return 0;
  const k = normalizeKey(word);
  const next = ((selectedIdxMap[k] ?? 0) + 1) % total;
  selectedIdxMap[k] = next;
  persistIndexMap();
  return next;
}

function escapeXml(s: string): string {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildOfflineVocabIllustration(
  word: string,
  topic?: string,
  pos?: string
): EnglishVocabImage {
  const t = (topic || 'general').toLowerCase();
  const p = (pos || 'vocab').toLowerCase();
  const paletteMap: Record<string, [string, string, string]> = {
    technology: ['#0ea5e9', '#1e3a8a', '#38bdf8'],
    business: ['#f59e0b', '#78350f', '#fbbf24'],
    academic: ['#8b5cf6', '#3b0764', '#a78bfa'],
    ielts: ['#06b6d4', '#164e63', '#22d3ee'],
    daily: ['#10b981', '#064e3b', '#34d399'],
  };
  const [c1, c2, accent] = paletteMap[t] || ['#38bdf8', '#1e293b', '#818cf8'];

  let glyph = `<circle cx="240" cy="112" r="34" fill="none" stroke="${accent}" stroke-width="4"/><path d="M226 112h28M240 98v28" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>`;
  if (t === 'technology') {
    glyph = `<rect x="206" y="84" width="68" height="48" rx="8" fill="none" stroke="${accent}" stroke-width="3.5"/><line x1="224" y1="144" x2="256" y2="144" stroke="${accent}" stroke-width="3.5" stroke-linecap="round"/><polyline points="225 108 235 118 256 98" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else if (t === 'business') {
    glyph = `<rect x="210" y="114" width="12" height="24" rx="2" fill="${accent}"/><rect x="234" y="98" width="12" height="40" rx="2" fill="#ffffff"/><rect x="258" y="82" width="12" height="56" rx="2" fill="${accent}"/><polyline points="214 102 240 88 264 74" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>`;
  } else if (t === 'academic' || t === 'ielts') {
    glyph = `<path d="M204 94l36-16 36 16-36 16-36-16z" fill="none" stroke="${accent}" stroke-width="3.5" stroke-linejoin="round"/><path d="M216 104v24c0 8 48 8 48 0v-24" fill="none" stroke="#ffffff" stroke-width="3"/>`;
  } else if (t === 'daily') {
    glyph = `<circle cx="240" cy="110" r="28" fill="none" stroke="${accent}" stroke-width="3.5"/><polyline points="240 94 240 110 252 118" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>`;
  }

  const label = escapeXml((word || 'VOCAB').slice(0, 22).toUpperCase());
  const sub = escapeXml(`${(topic || 'english').toUpperCase()} • ${p.toUpperCase()}`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 240">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c2}"/>
        <stop offset="100%" stop-color="${c1}"/>
      </linearGradient>
    </defs>
    <rect width="480" height="240" fill="url(#bg)"/>
    <circle cx="72" cy="48" r="64" fill="#ffffff" fill-opacity="0.06"/>
    <circle cx="422" cy="204" r="82" fill="#ffffff" fill-opacity="0.08"/>
    ${glyph}
    <text x="240" y="182" text-anchor="middle" fill="#ffffff" font-family="Segoe UI, sans-serif" font-size="22" font-weight="800" letter-spacing="1.2">${label}</text>
    <text x="240" y="206" text-anchor="middle" fill="rgba(255,255,255,0.78)" font-family="Segoe UI, sans-serif" font-size="11" font-weight="600" letter-spacing="1.5">${sub}</text>
  </svg>`;

  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return {
    url: dataUrl,
    thumb_url: dataUrl,
    source: 'Minh họa Offline',
    caption: `${word} (${topic || 'english'})`,
    attribution: 'Offline Vector Card',
    isOfflineSvg: true,
  };
}

export function getCachedVocabImagesSync(
  word: string,
  topic?: string,
  pos?: string
): EnglishVocabImage[] | null {
  hydrateStorageOnce();
  const k = normalizeKey(word);
  if (!k) return null;

  const custom = customImgMap[k];
  const cached = ramCache.get(k);
  if (custom) {
    const customItem: EnglishVocabImage = {
      url: custom,
      thumb_url: custom,
      source: 'Ảnh riêng',
      caption: `Ảnh tùy chỉnh cho "${word}"`,
      attribution: 'Lưu cục bộ',
      isCustom: true,
    };
    return cached && cached.items.length > 0 ? [customItem, ...cached.items] : [customItem];
  }
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.items.length > 0
      ? cached.items
      : [buildOfflineVocabIllustration(word, topic, pos)];
  }
  return null;
}

export type VocabImageQueryItem = Pick<
  EnglishVocabItem,
  'word' | 'topic' | 'part_of_speech'
> & {
  definition_en?: string;
  example_en?: string;
};

export async function resolveVocabImages(
  item: VocabImageQueryItem,
  forceRefresh = false
): Promise<EnglishVocabImage[]> {
  hydrateStorageOnce();
  const word = (item.word || '').trim();
  const k = normalizeKey(word);
  if (!k) return [];

  const custom = customImgMap[k];
  const buildWithCustom = (remote: EnglishVocabImage[]): EnglishVocabImage[] => {
    const list: EnglishVocabImage[] = [];
    if (custom) {
      list.push({
        url: custom,
        thumb_url: custom,
        source: 'Ảnh riêng',
        caption: `Ảnh tùy chỉnh cho "${word}"`,
        attribution: 'Lưu cục bộ',
        isCustom: true,
      });
    }
    list.push(...remote);
    if (list.length === 0) {
      list.push(buildOfflineVocabIllustration(word, item.topic, item.part_of_speech));
    }
    return list;
  };

  if (!forceRefresh) {
    const cached = ramCache.get(k);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return buildWithCustom(cached.items);
    }
  }

  let pending = inFlightMap.get(k);
  if (!pending) {
    const curated = lookupCuratedVisualScenes(word);
    pending = invoke<EnglishVocabImage[]>('fetch_english_vocab_images', {
      word,
      topic: item.topic || null,
      pos: item.part_of_speech || null,
      definition: item.definition_en || null,
      example: item.example_en || null,
      visualQuery: curated ? curated[0] : null,
      visualQueryAlt: curated ? curated[1] : null,
      limit: 5,
    })
      .then((res) => (Array.isArray(res) ? res : []))
      .catch(() => [] as EnglishVocabImage[])
      .finally(() => {
        inFlightMap.delete(k);
      });
    inFlightMap.set(k, pending);
  }

  const fetched = await pending;
  ramCache.set(k, { ts: Date.now(), items: fetched });
  persistImgCache();
  return buildWithCustom(fetched);
}

export function prefetchVocabImages(items: VocabImageQueryItem[], maxCount = 4): void {
  if (!isVocabImagesEnabled()) return;
  hydrateStorageOnce();
  let queued = 0;
  for (const it of items) {
    if (queued >= maxCount) break;
    const k = normalizeKey(it.word);
    if (!k || ramCache.has(k) || inFlightMap.has(k)) continue;
    queued += 1;
    void resolveVocabImages(it).catch(() => {});
  }
}

export async function getVocabImagePackStatus(words: string[]): Promise<VocabImagePackStatus> {
  return invoke<VocabImagePackStatus>('get_english_vocab_image_pack_status', { words }).catch(
    () => ({ cached_count: 0, total_count: words.length, disk_files_count: 0 })
  );
}

export async function syncVocabImagePack(
  items: VocabImageQueryItem[],
  maxDownload = 30
): Promise<VocabImagePackResult> {
  const payload = items.map((it) => {
    const curated = lookupCuratedVisualScenes(it.word);
    return {
      word: it.word,
      topic: it.topic || null,
      pos: it.part_of_speech || null,
      definition: it.definition_en || null,
      example: it.example_en || null,
      visual_query: curated ? curated[0] : null,
      visual_query_alt: curated ? curated[1] : null,
    };
  });
  const res = await invoke<VocabImagePackResult>('sync_english_vocab_image_pack', {
    items: payload,
    maxDownload,
  });
  return res;
}
