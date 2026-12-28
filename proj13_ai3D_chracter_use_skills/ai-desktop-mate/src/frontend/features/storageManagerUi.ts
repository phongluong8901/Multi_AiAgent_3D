/**
 * storageManagerUi.ts - Unified Disk + WebView Storage Auditor & Bloat Cleaner
 *
 * Scans & cleans:
 * - WebView IndexedDB stores: Book Studio MP3 audiobooks, TTS chunk cache, translations,
 *   offline books, 3D animation sprite previews, cached VRM/GLB 3D models.
 * - WebView localStorage entries (sorted by size) & CacheStorage API.
 * - Native disk storage (via Rust Tauri backend): AppData logs/temp, vocab image caches,
 *   Piper offline TTS (~85MB), SQLite VACUUM/WAL compaction, and Top 30 largest files.
 */
import { invoke } from '@tauri-apps/api/core';
import { storageManagerModalHtml } from '../components/storageManagerModal';
import { makeDialogDraggable } from '../dialogs/dragHelper';
import { clearAllSpritePreviews } from './animSpritePreview';
import '../styles/storage-manager.css';

export interface StorageManagerDeps {
  syncHitboxToRust: (force?: boolean) => void;
  speakMessage: (msg: string) => void;
  onBeforeOpen?: () => void;
}

interface DiskStorageCategory {
  id: string;
  label: string;
  description: string;
  bytes: number;
  file_count: number;
  cleanable: boolean;
  action_label: string;
  risk_level: 'safe' | 'caution' | 'protected' | string;
}

interface BloatedFileItem {
  path: string;
  display_path: string;
  category: string;
  bytes: number;
  modified_ts: number;
  safe_to_delete: boolean;
  protected_reason?: string | null;
}

interface DiskStorageReport {
  total_bytes: number;
  total_files: number;
  app_data_dir: string;
  legacy_data_dir: string;
  categories: DiskStorageCategory[];
  largest_files: BloatedFileItem[];
}

interface StorageCleanResult {
  ok: boolean;
  freed_bytes: number;
  removed_files: number;
  message: string;
}

interface WebViewBucket {
  id: string;
  dbName?: string;
  storeName?: string;
  label: string;
  description: string;
  bytes: number;
  itemCount: number;
  risk: 'safe' | 'caution';
  actionLabel: string;
  color: string;
}

interface LocalStorageEntryStat {
  key: string;
  bytes: number;
  safeToDelete: boolean;
}

let initialized = false;
let isOpen = false;
let activeTab: 'overview' | 'files' | 'webview' = 'overview';
let depsRef: StorageManagerDeps | null = null;
let scanning = false;
let diskReport: DiskStorageReport | null = null;
let diskBackendUnavailable = false;
let webViewBuckets: WebViewBucket[] = [];
let webViewEstimateBytes = 0;
let localStorageStats: LocalStorageEntryStat[] = [];
let sessionFreedBytes = 0;

interface StorageGuardConfig {
  warnThresholdMb: number;
  autoCleanOnBoot: boolean;
  lastWarnTs: number;
}

const STORAGE_GUARD_KEY = 'mate_storage_guard_v1';

function loadStorageGuardConfig(): StorageGuardConfig {
  try {
    const raw = localStorage.getItem(STORAGE_GUARD_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<StorageGuardConfig>;
      return {
        warnThresholdMb: typeof p.warnThresholdMb === 'number' ? p.warnThresholdMb : 300,
        autoCleanOnBoot: Boolean(p.autoCleanOnBoot),
        lastWarnTs: typeof p.lastWarnTs === 'number' ? p.lastWarnTs : 0,
      };
    }
  } catch {
    // ignore
  }
  return { warnThresholdMb: 300, autoCleanOnBoot: false, lastWarnTs: 0 };
}

function saveStorageGuardConfig(cfg: StorageGuardConfig): void {
  try {
    localStorage.setItem(STORAGE_GUARD_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

function addSessionFreedBytes(bytes: number): void {
  if (!Number.isFinite(bytes) || bytes <= 0) return;
  sessionFreedBytes += bytes;
  const badge = $('stg-session-freed-badge');
  if (badge && sessionFreedBytes > 0) {
    badge.style.display = 'inline-flex';
    badge.textContent = `Đã dọn phiên này: ${formatBytes(sessionFreedBytes)}`;
  }
}

function $(id: string): HTMLElement | null {
  return document.getElementById(id);
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'
  );
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${Math.round(bytes)} B`;
}

function formatModifiedDate(tsSec: number): string {
  if (!tsSec) return '';
  try {
    const d = new Date(tsSec * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

function estimateValueBytes(val: unknown, depth = 0): number {
  if (val == null || depth > 5) return 0;
  if (typeof val === 'string') return val.length * 2;
  if (typeof val === 'number' || typeof val === 'boolean') return 8;
  if (val instanceof Blob) return val.size;
  if (val instanceof ArrayBuffer) return val.byteLength;
  if (ArrayBuffer.isView(val)) return val.byteLength;
  if (Array.isArray(val)) {
    let sum = 16;
    for (let i = 0; i < val.length; i++) sum += estimateValueBytes(val[i], depth + 1);
    return sum;
  }
  if (typeof val === 'object') {
    let sum = 32;
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      sum += k.length * 2 + estimateValueBytes(v, depth + 1);
    }
    return sum;
  }
  return 0;
}

async function measureIndexedDbStore(
  dbName: string,
  storeName: string
): Promise<{ bytes: number; count: number }> {
  if (typeof indexedDB === 'undefined') return { bytes: 0, count: 0 };
  return new Promise((resolve) => {
    let openedDb: IDBDatabase | null = null;
    try {
      const req = indexedDB.open(dbName);
      req.onupgradeneeded = () => {
        // Do not accidentally create an empty database if it never existed
        req.transaction?.abort();
      };
      req.onsuccess = () => {
        openedDb = req.result;
        if (!openedDb.objectStoreNames.contains(storeName)) {
          openedDb.close();
          resolve({ bytes: 0, count: 0 });
          return;
        }
        try {
          const tx = openedDb.transaction(storeName, 'readonly');
          const store = tx.objectStore(storeName);
          const allReq = store.getAll();
          allReq.onsuccess = () => {
            const rows = (allReq.result || []) as unknown[];
            let total = 0;
            for (const row of rows) {
              total += estimateValueBytes(row);
            }
            openedDb?.close();
            resolve({ bytes: total, count: rows.length });
          };
          allReq.onerror = () => {
            openedDb?.close();
            resolve({ bytes: 0, count: 0 });
          };
        } catch {
          openedDb?.close();
          resolve({ bytes: 0, count: 0 });
        }
      };
      req.onerror = () => resolve({ bytes: 0, count: 0 });
    } catch {
      resolve({ bytes: 0, count: 0 });
    }
  });
}

async function clearIndexedDbStore(dbName: string, storeName: string): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  if (dbName === 'mate_anim_sprites_v1' && storeName === 'sprites') {
    await clearAllSpritePreviews();
    return true;
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(dbName);
      req.onupgradeneeded = () => {
        req.transaction?.abort();
      };
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(storeName)) {
          db.close();
          resolve(true);
          return;
        }
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).clear();
        tx.oncomplete = () => {
          db.close();
          resolve(true);
        };
        tx.onerror = () => {
          db.close();
          resolve(false);
        };
      };
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function scanWebViewStorage(): Promise<void> {
  const [
    bookAudio,
    bookTts,
    bookTrans,
    bookUser,
    animSprites,
    vrmModels,
  ] = await Promise.all([
    measureIndexedDbStore('duck_book_studio_db_v1', 'chapter_audiobooks'),
    measureIndexedDbStore('duck_book_studio_db_v1', 'tts_audio_cache'),
    measureIndexedDbStore('duck_book_studio_db_v1', 'translated_chapters'),
    measureIndexedDbStore('duck_book_studio_db_v1', 'user_books'),
    measureIndexedDbStore('mate_anim_sprites_v1', 'sprites'),
    measureIndexedDbStore('AiDesktopMateDb', 'models'),
  ]);

  let lsTotal = 0;
  const lsList: LocalStorageEntryStat[] = [];
  const protectedLsPrefixes = ['mate_app_theme', 'mate_active_character_type', 'mate_clack_', 'mate_snow_'];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) || '';
      const bytes = (key.length + val.length) * 2;
      lsTotal += bytes;
      const isProt = protectedLsPrefixes.some((p) => key.startsWith(p));
      lsList.push({ key, bytes, safeToDelete: !isProt });
    }
  } catch {
    // ignore
  }
  lsList.sort((a, b) => b.bytes - a.bytes);
  localStorageStats = lsList;

  let cacheApiBytes = 0;
  let cacheApiCount = 0;
  try {
    if ('caches' in window) {
      const names = await caches.keys();
      cacheApiCount = names.length;
      for (const name of names) {
        const c = await caches.open(name);
        const reqs = await c.keys();
        cacheApiBytes += reqs.length * 48 * 1024;
      }
    }
  } catch {
    // ignore
  }

  webViewEstimateBytes = 0;
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number' && Number.isFinite(est.usage)) {
        webViewEstimateBytes = est.usage;
      }
    }
  } catch {
    // ignore
  }

  webViewBuckets = [
    {
      id: 'idb_book_mp3',
      dbName: 'duck_book_studio_db_v1',
      storeName: 'chapter_audiobooks',
      label: 'Book Studio — File MP3 Sách Nói (Offline)',
      description: 'Các chương sách nói đã ghép thành file MP3 lưu trên máy (có thể tạo lại bất cứ lúc nào).',
      bytes: bookAudio.bytes,
      itemCount: bookAudio.count,
      risk: 'safe',
      actionLabel: 'Xóa MP3 Cache',
      color: '#f59e0b',
    },
    {
      id: 'idb_book_tts',
      dbName: 'duck_book_studio_db_v1',
      storeName: 'tts_audio_cache',
      label: 'Book Studio — Cache Giọng Đọc TTS Từng Đoạn',
      description: 'Bộ nhớ đệm âm thanh Neural/Piper từng đoạn đọc để phát mượt 0ms.',
      bytes: bookTts.bytes,
      itemCount: bookTts.count,
      risk: 'safe',
      actionLabel: 'Xóa Cache TTS',
      color: '#38bdf8',
    },
    {
      id: 'idb_anim_sprites',
      dbName: 'mate_anim_sprites_v1',
      storeName: 'sprites',
      label: 'Thư Viện Hoạt Ảnh — Preview 3D WebP',
      description: 'Các ảnh động Sprite Sheet 3D quay từ MuJoCo ONNX để xem trước khi rê chuột.',
      bytes: animSprites.bytes,
      itemCount: animSprites.count,
      risk: 'safe',
      actionLabel: 'Xóa Preview 3D',
      color: '#10b981',
    },
    {
      id: 'idb_vrm_models',
      dbName: 'AiDesktopMateDb',
      storeName: 'models',
      label: 'Cache Model 3D VRM / GLB Đã Nạp',
      description: 'File nhân vật .VRM / .GLB tùy chỉnh đang lưu đệm trong trình duyệt.',
      bytes: vrmModels.bytes,
      itemCount: vrmModels.count,
      risk: 'caution',
      actionLabel: 'Xóa Model Cache',
      color: '#a855f7',
    },
    {
      id: 'idb_book_trans',
      dbName: 'duck_book_studio_db_v1',
      storeName: 'translated_chapters',
      label: 'Book Studio — Bản Dịch Tiếng Việt Offline',
      description: 'Các chương sách Tiếng Anh đã dịch sang Tiếng Việt để đọc lại không cần dịch lại.',
      bytes: bookTrans.bytes,
      itemCount: bookTrans.count,
      risk: 'caution',
      actionLabel: 'Xóa Bản Dịch',
      color: '#6366f1',
    },
    {
      id: 'idb_book_user',
      dbName: 'duck_book_studio_db_v1',
      storeName: 'user_books',
      label: 'Book Studio — Tủ Sách Đã Tải / Import EPUB',
      description: 'Sách bạn đã lưu vào Tủ Của Tôi từ Kho Online hoặc nạp từ máy tính.',
      bytes: bookUser.bytes,
      itemCount: bookUser.count,
      risk: 'caution',
      actionLabel: 'Xóa Tủ Sách',
      color: '#ec4899',
    },
    {
      id: 'browser_cache_api',
      label: 'Cache Trình Duyệt (CacheStorage & localStorage)',
      description: `${lsList.length} khóa cấu hình localStorage (${formatBytes(lsTotal)}) và ${cacheApiCount} kho CacheStorage.`,
      bytes: lsTotal + cacheApiBytes,
      itemCount: lsList.length + cacheApiCount,
      risk: 'safe',
      actionLabel: 'Dọn Cache Web',
      color: '#64748b',
    },
  ];
}

function setStatusLine(text: string) {
  const el = $('stg-status-line');
  if (el) el.textContent = text;
}

function renderAllViews() {
  const webMeasuredBytes = webViewBuckets.reduce((acc, b) => acc + b.bytes, 0);
  const webDisplayBytes = Math.max(webMeasuredBytes, webViewEstimateBytes);
  const diskBytes = diskReport?.total_bytes ?? 0;
  const grandTotal = diskBytes + webDisplayBytes;

  const reclaimableWeb = webViewBuckets
    .filter((b) => b.risk === 'safe' && b.id !== 'browser_cache_api')
    .reduce((acc, b) => acc + b.bytes, 0);
  const reclaimableDisk = (diskReport?.categories || [])
    .filter((c) => c.risk_level === 'safe' && c.id !== 'sqlite_db')
    .reduce((acc, c) => acc + c.bytes, 0);
  const reclaimableTotal = reclaimableWeb + reclaimableDisk;

  const totalBadge = $('stg-total-badge');
  if (totalBadge) totalBadge.textContent = formatBytes(grandTotal);
  const vTotal = $('stg-val-total');
  if (vTotal) vTotal.textContent = formatBytes(grandTotal);
  const vRec = $('stg-val-reclaimable');
  if (vRec) vRec.textContent = formatBytes(reclaimableTotal);
  const vDisk = $('stg-val-disk');
  if (vDisk) vDisk.textContent = diskBackendUnavailable ? 'Chờ rebuild' : formatBytes(diskBytes);
  const vWeb = $('stg-val-webview');
  if (vWeb) vWeb.textContent = formatBytes(webDisplayBytes);

  // Render stacked distribution bar
  const distBar = $('stg-dist-bar');
  const distLegend = $('stg-dist-legend');
  if (distBar && distLegend) {
    const segments: Array<{ label: string; bytes: number; color: string }> = [
      {
        label: 'Sách Nói & TTS',
        bytes:
          (webViewBuckets.find((b) => b.id === 'idb_book_mp3')?.bytes || 0) +
          (webViewBuckets.find((b) => b.id === 'idb_book_tts')?.bytes || 0),
        color: '#f59e0b',
      },
      {
        label: 'Piper / Model 3D',
        bytes:
          (diskReport?.categories.find((c) => c.id === 'piper_tts')?.bytes || 0) +
          (webViewBuckets.find((b) => b.id === 'idb_vrm_models')?.bytes || 0),
        color: '#a855f7',
      },
      {
        label: 'CSDL SQLite',
        bytes: diskReport?.categories.find((c) => c.id === 'sqlite_db')?.bytes || 0,
        color: '#38bdf8',
      },
      {
        label: 'Log / Cache Ảnh / Preview',
        bytes:
          (diskReport?.categories.find((c) => c.id === 'logs_temp')?.bytes || 0) +
          (diskReport?.categories.find((c) => c.id === 'vocab_images')?.bytes || 0) +
          (webViewBuckets.find((b) => b.id === 'idb_anim_sprites')?.bytes || 0),
        color: '#10b981',
      },
      {
        label: 'Sách, Live Apps & Khác',
        bytes: Math.max(
          0,
          grandTotal -
            ((webViewBuckets.find((b) => b.id === 'idb_book_mp3')?.bytes || 0) +
              (webViewBuckets.find((b) => b.id === 'idb_book_tts')?.bytes || 0) +
              (diskReport?.categories.find((c) => c.id === 'piper_tts')?.bytes || 0) +
              (webViewBuckets.find((b) => b.id === 'idb_vrm_models')?.bytes || 0) +
              (diskReport?.categories.find((c) => c.id === 'sqlite_db')?.bytes || 0) +
              (diskReport?.categories.find((c) => c.id === 'logs_temp')?.bytes || 0) +
              (diskReport?.categories.find((c) => c.id === 'vocab_images')?.bytes || 0) +
              (webViewBuckets.find((b) => b.id === 'idb_anim_sprites')?.bytes || 0))
        ),
        color: '#64748b',
      },
    ].filter((s) => s.bytes > 0);

    const denom = Math.max(1, grandTotal);
    distBar.innerHTML =
      segments.length > 0
        ? segments
            .map(
              (s) =>
                `<span class="stg-dist-seg" style="width: ${Math.max(2, (s.bytes / denom) * 100).toFixed(2)}%; background: ${s.color};" title="${esc(s.label)}: ${formatBytes(s.bytes)}"></span>`
            )
            .join('')
        : '<span class="stg-dist-seg" style="width: 100%; background: rgba(148,163,184,0.22);"></span>';

    distLegend.innerHTML = segments
      .map(
        (s) =>
          `<span class="stg-legend-item"><i style="background: ${s.color};"></i>${esc(s.label)} <b>${formatBytes(s.bytes)}</b></span>`
      )
      .join('');
  }

  // Tab 1: Overview Categories (both WebView + Disk merged & sorted by size)
  const catList = $('stg-categories-list');
  if (catList) {
    type UnifiedRow = {
      source: 'disk' | 'web';
      id: string;
      label: string;
      description: string;
      bytes: number;
      countText: string;
      risk: string;
      cleanable: boolean;
      actionLabel: string;
    };

    const rows: UnifiedRow[] = [];
    for (const c of diskReport?.categories || []) {
      rows.push({
        source: 'disk',
        id: c.id,
        label: c.label,
        description: c.description,
        bytes: c.bytes,
        countText: `${c.file_count} file · Ổ cứng`,
        risk: c.risk_level,
        cleanable: c.cleanable,
        actionLabel: c.action_label,
      });
    }
    for (const b of webViewBuckets) {
      rows.push({
        source: 'web',
        id: b.id,
        label: b.label,
        description: b.description,
        bytes: b.bytes,
        countText: `${b.itemCount} mục · WebView`,
        risk: b.risk,
        cleanable: b.bytes > 0,
        actionLabel: b.actionLabel,
      });
    }
    rows.sort((a, b) => b.bytes - a.bytes);

    catList.innerHTML = rows
      .map((r) => {
        const riskBadge =
          r.risk === 'safe'
            ? '<span class="stg-risk-chip safe">An toàn</span>'
            : r.risk === 'caution'
              ? '<span class="stg-risk-chip caution">Cân nhắc</span>'
              : '<span class="stg-risk-chip protected">Hệ thống</span>';
        const pct = grandTotal > 0 ? Math.min(100, (r.bytes / grandTotal) * 100) : 0;
        return `
          <div class="stg-row">
            <div class="stg-row-main">
              <div class="stg-row-top">
                <span class="stg-row-title">${esc(r.label)}</span>
                ${riskBadge}
                <span class="stg-row-meta">${esc(r.countText)}</span>
              </div>
              <div class="stg-row-desc">${esc(r.description)}</div>
              <div class="stg-row-bar"><span style="width: ${pct.toFixed(1)}%;"></span></div>
            </div>
            <div class="stg-row-right">
              <strong class="stg-row-size">${formatBytes(r.bytes)}</strong>
              ${
                r.cleanable
                  ? `<button class="action-btn stg-act-btn ${r.risk === 'caution' ? 'is-caution' : ''}" type="button" data-stg-clean-src="${r.source}" data-stg-clean-id="${esc(r.id)}">${esc(r.actionLabel)}</button>`
                  : `<span class="stg-empty-tag">${r.bytes === 0 ? 'Trống' : esc(r.actionLabel)}</span>`
              }
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Tab 2: Largest Disk Files
  const diskBanner = $('stg-disk-banner');
  const filesList = $('stg-files-list');
  if (diskBanner) {
    if (diskBackendUnavailable) {
      diskBanner.style.display = 'block';
      diskBanner.textContent =
        'Lệnh quét file ổ cứng Rust mới chưa có trong bản .exe đang chạy. Tắt app và chạy lại "npm run tauri dev" một lần để bật quét & xóa trực tiếp file trên ổ cứng (phần WebView / IndexedDB vẫn hoạt động ngay lập tức).';
    } else if (diskReport) {
      diskBanner.style.display = 'block';
      diskBanner.textContent = `Thư mục dữ liệu: ${diskReport.app_data_dir} (${diskReport.total_files} file, tổng ${formatBytes(diskReport.total_bytes)})`;
    } else {
      diskBanner.style.display = 'none';
    }
  }
  if (filesList) {
    const largest = diskReport?.largest_files || [];
    if (largest.length === 0) {
      filesList.innerHTML = `<div class="stg-empty-msg">${diskBackendUnavailable ? 'Chưa kết nối được bộ quét ổ cứng Rust.' : 'Không có file nào phình lớn trong thư mục dữ liệu app.'}</div>`;
    } else {
      const maxB = Math.max(1, largest[0].bytes);
      filesList.innerHTML = largest
        .map((f) => {
          const pct = Math.min(100, (f.bytes / maxB) * 100);
          return `
            <div class="stg-row stg-file-row">
              <div class="stg-row-main">
                <div class="stg-row-top">
                  <span class="stg-row-title stg-mono" title="${esc(f.path)}">${esc(f.display_path)}</span>
                  <span class="stg-row-meta">${formatModifiedDate(f.modified_ts)}</span>
                </div>
                ${f.protected_reason ? `<div class="stg-row-desc">${esc(f.protected_reason)}</div>` : ''}
                <div class="stg-row-bar"><span style="width: ${pct.toFixed(1)}%;"></span></div>
              </div>
              <div class="stg-row-right">
                <strong class="stg-row-size">${formatBytes(f.bytes)}</strong>
                ${
                  f.safe_to_delete
                    ? `<button class="action-btn stg-act-btn is-danger" type="button" data-stg-del-file="${esc(f.path)}">Xóa file</button>`
                    : '<span class="stg-risk-chip protected">Được bảo vệ</span>'
                }
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  // Tab 3: Detailed WebView & localStorage
  const webList = $('stg-webview-list');
  if (webList) {
    const topLs = localStorageStats.slice(0, 25);
    const idbSummaryHtml = webViewBuckets
      .filter((b) => b.dbName)
      .map(
        (b) => `
          <div class="stg-row">
            <div class="stg-row-main">
              <div class="stg-row-top">
                <span class="stg-row-title">${esc(b.label)}</span>
                <span class="stg-row-meta">${esc(b.dbName || '')} / ${esc(b.storeName || '')} (${b.itemCount} mục)</span>
              </div>
            </div>
            <div class="stg-row-right">
              <strong class="stg-row-size">${formatBytes(b.bytes)}</strong>
              ${
                b.bytes > 0
                  ? `<button class="action-btn stg-act-btn ${b.risk === 'caution' ? 'is-caution' : ''}" type="button" data-stg-clean-src="web" data-stg-clean-id="${esc(b.id)}">Xóa</button>`
                  : '<span class="stg-empty-tag">Trống</span>'
              }
            </div>
          </div>
        `
      )
      .join('');

    const lsHtml = topLs
      .map(
        (item) => `
          <div class="stg-row stg-ls-row">
            <div class="stg-row-main">
              <div class="stg-row-top">
                <span class="stg-row-title stg-mono">${esc(item.key)}</span>
                <span class="stg-row-meta">localStorage</span>
              </div>
            </div>
            <div class="stg-row-right">
              <strong class="stg-row-size">${formatBytes(item.bytes)}</strong>
              ${
                item.safeToDelete
                  ? `<button class="action-btn stg-act-btn is-danger" type="button" data-stg-del-ls="${esc(item.key)}">Xóa key</button>`
                  : '<span class="stg-risk-chip protected">Cấu hình</span>'
              }
            </div>
          </div>
        `
      )
      .join('');

    webList.innerHTML =
      idbSummaryHtml +
      `<div class="stg-subhead" style="margin-top: 10px;">Top khóa localStorage lớn nhất (${localStorageStats.length} khóa)</div>` +
      (lsHtml || '<div class="stg-empty-msg">localStorage trống.</div>');
  }
}

export async function runStorageScan(): Promise<void> {
  if (scanning) return;
  scanning = true;
  setStatusLine('Đang quét dung lượng ổ cứng AppData và bộ nhớ WebView...');
  try {
    await scanWebViewStorage();
    try {
      diskReport = await invoke<DiskStorageReport>('storage_scan_disk_usage');
      diskBackendUnavailable = false;
    } catch {
      diskReport = null;
      diskBackendUnavailable = true;
    }
    renderAllViews();
    const totalWeb = Math.max(
      webViewBuckets.reduce((a, b) => a + b.bytes, 0),
      webViewEstimateBytes
    );
    const totalDisk = diskReport?.total_bytes ?? 0;
    setStatusLine(
      `Quét xong: Tổng ${formatBytes(totalDisk + totalWeb)} (Ổ cứng: ${diskBackendUnavailable ? 'chờ rebuild Rust' : formatBytes(totalDisk)} · WebView: ${formatBytes(totalWeb)}).`
    );
  } finally {
    scanning = false;
    window.setTimeout(() => depsRef?.syncHitboxToRust(true), 25);
  }
}

async function handleCleanWebBucket(id: string): Promise<void> {
  const bucket = webViewBuckets.find((b) => b.id === id);
  if (!bucket) return;
  if (bucket.risk === 'caution') {
    const ok = window.confirm(
      `Xác nhận xóa "${bucket.label}" (${formatBytes(bucket.bytes)})? Dữ liệu này sẽ bị xóa khỏi máy.`
    );
    if (!ok) return;
  }
  setStatusLine(`Đang dọn ${bucket.label}...`);
  if (id === 'browser_cache_api') {
    try {
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      }
    } catch {
      // ignore
    }
  } else if (bucket.dbName && bucket.storeName) {
    await clearIndexedDbStore(bucket.dbName, bucket.storeName);
  }
  depsRef?.speakMessage(`[STORAGE] Đã dọn sạch ${bucket.label} (${formatBytes(bucket.bytes)})!`);
  addSessionFreedBytes(bucket.bytes);
  await runStorageScan();
}

async function handleCleanDiskCategory(catId: string): Promise<void> {
  if (catId === 'piper_tts') {
    const ok = window.confirm(
      'Xác nhận gỡ Model giọng đọc Offline Piper ONNX (~85 MB)? Bạn có thể cài lại bất cứ lúc nào trong Book Studio.'
    );
    if (!ok) return;
  }
  setStatusLine(`Đang xử lý dọn nhóm ổ cứng (${catId})...`);
  try {
    const res = await invoke<StorageCleanResult>('storage_clean_category', { category: catId });
    addSessionFreedBytes(res.freed_bytes || 0);
    depsRef?.speakMessage(`[STORAGE] ${res.message}`);
    setStatusLine(res.message);
  } catch (err) {
    setStatusLine(`[LỖI] ${String(err)}`);
  }
  await runStorageScan();
}

async function handleQuickSafeClean(): Promise<void> {
  setStatusLine('Đang chạy Dọn Nhanh An Toàn (Log/Temp, Cache TTS, Preview 3D, Cache Ảnh, Nén DB)...');
  let freed = 0;

  // 1. Clean safe WebView caches (keeps offline books, translations, VRM models, settings!)
  for (const id of ['idb_book_tts', 'idb_anim_sprites']) {
    const b = webViewBuckets.find((x) => x.id === id);
    if (b && b.bytes > 0 && b.dbName && b.storeName) {
      await clearIndexedDbStore(b.dbName, b.storeName);
      freed += b.bytes;
    }
  }
  try {
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
  } catch {
    // ignore
  }

  // 2. Clean safe disk caches + VACUUM SQLite if Rust commands available
  if (!diskBackendUnavailable) {
    for (const cat of ['logs_temp', 'vocab_images', 'vacuum_db']) {
      try {
        const r = await invoke<StorageCleanResult>('storage_clean_category', { category: cat });
        freed += r.freed_bytes || 0;
      } catch {
        // continue cleaning other safe categories
      }
    }
  }

  addSessionFreedBytes(freed);
  await runStorageScan();
  const msg = `Dọn Nhanh An Toàn hoàn tất! Đã thu hồi ~${formatBytes(freed)} (giữ nguyên Sách, Trí nhớ & Cài đặt).`;
  setStatusLine(msg);
  depsRef?.speakMessage(`[STORAGE] ${msg}`);
}

function setTab(tab: typeof activeTab) {
  activeTab = tab;
  document.querySelectorAll<HTMLButtonElement>('#storage-manager-modal [data-stg-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.stgTab === tab);
  });
  const map: Record<typeof activeTab, string> = {
    overview: 'stg-pane-overview',
    files: 'stg-pane-files',
    webview: 'stg-pane-webview',
  };
  (Object.keys(map) as Array<typeof activeTab>).forEach((k) => {
    const el = $(map[k]);
    if (el) el.style.display = k === tab ? '' : 'none';
  });
  window.setTimeout(() => depsRef?.syncHitboxToRust(true), 25);
}

export function isStorageManagerOpen(): boolean {
  return isOpen;
}

export function toggleStorageManager(force?: boolean): void {
  const modal = $('storage-manager-modal');
  if (!modal) return;
  const next = force !== undefined ? force : !isOpen;
  if (next) {
    depsRef?.onBeforeOpen?.();
    window.dispatchEvent(new CustomEvent('duck-close-other-modals', { detail: { except: 'storage' } }));
  }
  isOpen = next;
  modal.style.display = isOpen ? 'flex' : 'none';
  $('dock-btn-storage')?.classList.toggle('active', isOpen);
  if (isOpen) {
    void runStorageScan();
  }
  window.setTimeout(() => depsRef?.syncHitboxToRust(true), 30);
}

export function initStorageManagerUi(deps: StorageManagerDeps): void {
  depsRef = deps;
  if (initialized) return;
  initialized = true;

  if (!$('storage-manager-modal')) {
    const host = $('storage-manager-modal-host') || $('app-ui');
    if (host) {
      host.insertAdjacentHTML('beforeend', storageManagerModalHtml);
    }
  }

  const modal = $('storage-manager-modal');
  if (!modal) return;

  makeDialogDraggable(modal, '.stg-header', deps.syncHitboxToRust, {
    minWidth: 480,
    minHeight: 380,
  });

  $('btn-stg-close')?.addEventListener('click', () => toggleStorageManager(false));
  $('btn-stg-rescan')?.addEventListener('click', () => void runStorageScan());
  $('btn-stg-quick-clean')?.addEventListener('click', () => void handleQuickSafeClean());

  const guardCfg = loadStorageGuardConfig();
  const warnSel = $('select-stg-warn-mb') as HTMLSelectElement | null;
  const autoChk = $('chk-stg-auto-clean-boot') as HTMLInputElement | null;
  if (warnSel) {
    warnSel.value = String(guardCfg.warnThresholdMb);
    warnSel.addEventListener('change', () => {
      const cur = loadStorageGuardConfig();
      cur.warnThresholdMb = Math.max(0, parseInt(warnSel.value, 10) || 0);
      saveStorageGuardConfig(cur);
      setStatusLine(
        cur.warnThresholdMb > 0
          ? `Đã đặt ngưỡng tự cảnh báo bộ nhớ phình: ${cur.warnThresholdMb} MB.`
          : 'Đã tắt tự cảnh báo bộ nhớ phình.'
      );
    });
  }
  if (autoChk) {
    autoChk.checked = guardCfg.autoCleanOnBoot;
    autoChk.addEventListener('change', () => {
      const cur = loadStorageGuardConfig();
      cur.autoCleanOnBoot = autoChk.checked;
      saveStorageGuardConfig(cur);
      setStatusLine(
        cur.autoCleanOnBoot
          ? 'Đã bật tự dọn log/tạm & cache TTS đoạn mỗi khi khởi động app.'
          : 'Đã tắt tự dọn cache tạm khi khởi động.'
      );
    });
  }
  $('btn-stg-open-dir')?.addEventListener('click', () => {
    void invoke('storage_open_data_folder').catch(() => {
      setStatusLine('Cần khởi động lại app (npm run tauri dev) để mở thư mục AppData từ nút này.');
    });
  });

  modal.querySelectorAll<HTMLButtonElement>('[data-stg-tab]').forEach((b) => {
    b.addEventListener('click', () => setTab(b.dataset.stgTab as typeof activeTab));
  });

  modal.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const cleanBtn = target.closest<HTMLButtonElement>('[data-stg-clean-id]');
    if (cleanBtn) {
      const src = cleanBtn.dataset.stgCleanSrc;
      const id = cleanBtn.dataset.stgCleanId || '';
      if (src === 'web') void handleCleanWebBucket(id);
      else if (src === 'disk') void handleCleanDiskCategory(id);
      return;
    }

    const delFileBtn = target.closest<HTMLButtonElement>('[data-stg-del-file]');
    if (delFileBtn?.dataset.stgDelFile) {
      const filePath = delFileBtn.dataset.stgDelFile;
      const ok = window.confirm(`Xóa vĩnh viễn file phình này?\n${filePath}`);
      if (!ok) return;
      setStatusLine('Đang xóa file...');
      void invoke<StorageCleanResult>('storage_delete_file', { targetPath: filePath })
        .then((res) => {
          depsRef?.speakMessage(`[STORAGE] ${res.message}`);
          setStatusLine(res.message);
          return runStorageScan();
        })
        .catch((err) => {
          setStatusLine(`[LỖI] ${String(err)}`);
        });
      return;
    }

    const delLsBtn = target.closest<HTMLButtonElement>('[data-stg-del-ls]');
    if (delLsBtn?.dataset.stgDelLs) {
      const key = delLsBtn.dataset.stgDelLs;
      try {
        localStorage.removeItem(key);
        setStatusLine(`Đã xóa khóa localStorage "${key}".`);
      } catch {
        // ignore
      }
      void runStorageScan();
    }
  });

  window.addEventListener('duck-close-other-modals', (ev) => {
    const except = (ev as CustomEvent<{ except?: string }>)?.detail?.except;
    if (except === 'storage') return;
    if (isOpen) toggleStorageManager(false);
  });

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && isOpen) {
        e.stopImmediatePropagation();
        toggleStorageManager(false);
      }
    },
    true
  );
}

/**
 * Lightweight background storage guard run once after startup settles:
 * 1. If user opted into `autoCleanOnBoot`, silently cleans safe temp/logs & TTS chunk cache.
 * 2. If total usage exceeds configured `warnThresholdMb` (max once per 12h), gently alerts the user.
 */
export async function runBackgroundStorageGuard(deps: StorageManagerDeps): Promise<void> {
  const cfg = loadStorageGuardConfig();
  if (!cfg.autoCleanOnBoot && cfg.warnThresholdMb <= 0) return;

  try {
    if (cfg.autoCleanOnBoot) {
      let autoFreed = 0;
      await scanWebViewStorage();
      const ttsBucket = webViewBuckets.find((b) => b.id === 'idb_book_tts');
      if (ttsBucket && ttsBucket.bytes > 0 && ttsBucket.dbName && ttsBucket.storeName) {
        await clearIndexedDbStore(ttsBucket.dbName, ttsBucket.storeName);
        autoFreed += ttsBucket.bytes;
      }
      try {
        const r = await invoke<StorageCleanResult>('storage_clean_category', { category: 'logs_temp' });
        autoFreed += r.freed_bytes || 0;
      } catch {
        // ignore if disk command unavailable
      }
      if (autoFreed > 1024 * 1024) {
        addSessionFreedBytes(autoFreed);
        deps.speakMessage(`[BỘ NHỚ] Đã tự dọn an toàn ~${formatBytes(autoFreed)} cache tạm khi khởi động.`);
      }
    }

    if (cfg.warnThresholdMb > 0) {
      const now = Date.now();
      if (now - cfg.lastWarnTs < 12 * 60 * 60 * 1000) return;
      await scanWebViewStorage();
      let diskBytes = 0;
      try {
        const rep = await invoke<DiskStorageReport>('storage_scan_disk_usage');
        diskBytes = rep.total_bytes || 0;
      } catch {
        diskBytes = 0;
      }
      const webBytes = Math.max(
        webViewBuckets.reduce((a, b) => a + b.bytes, 0),
        webViewEstimateBytes
      );
      const totalBytes = diskBytes + webBytes;
      const limitBytes = cfg.warnThresholdMb * 1024 * 1024;
      if (totalBytes >= limitBytes) {
        cfg.lastWarnTs = now;
        saveStorageGuardConfig(cfg);
        deps.speakMessage(
          `[BỘ NHỚ] Dung lượng app đang đạt ${formatBytes(totalBytes)} (vượt ngưỡng ${cfg.warnThresholdMb} MB). Bạn có thể mở nút Bộ nhớ để Dọn Nhanh An Toàn.`
        );
      }
    }
  } catch {
    // non-fatal background audit
  }
}
