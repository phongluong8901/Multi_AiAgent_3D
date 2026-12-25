import { invoke } from '@tauri-apps/api/core';
import '../styles/book-studio.css';
import { bookStudioModalHtml } from '../components/bookStudioModal';
import type { DialogInteractOptions } from '../dialogs/dragHelper';
import { getResolvedAppTheme } from './appTheme';
import { stopDuckVoiceTts } from './voiceTts';
import {
  BOOK_CATEGORY_LABELS,
  BookCategory,
  BookHighlight,
  BookItem,
  BookLanguage,
  CURATED_BOOKS,
  DownloadProgressInfo,
  OnlineSearchResult,
  deleteUserBook,
  fetchArchiveAudioTracks,
  fetchGutenbergFullText,
  fetchRealAudiobookTracksForBook,
  fetchWikisourceContentByLang,
  fetchWikisourceViContent,
  isAbortError,
  loadAllBookProgress,
  loadBookHighlights,
  loadSavedUserBooks,
  parseImportedBookFile,
  saveBookHighlights,
  saveBookProgress,
  saveUserBook,
  searchArchiveAudiobooks,
  searchGutenbergBooks,
  searchLibriVoxAudiobooks,
  searchWikisourceVi,
  splitRawTextIntoChapters,
} from './bookStudio/bookCatalog';

export interface BookStudioAiConfig {
  apiKey: string;
  model: string;
  local: boolean;
  ollama: string;
}

export interface BookStudioDeps {
  getAiConfig: () => BookStudioAiConfig;
  closeOthers: () => void;
  syncHitboxToRust: (force?: boolean) => void;
  speakMessage: (msg: string) => void;
  makeDialogDraggable: (
    el: HTMLElement | null,
    handleSelector: string,
    onUpdate: (force: boolean) => void,
    opts?: DialogInteractOptions
  ) => void;
}

type BookNavView = 'shelf' | 'reader' | 'online' | 'library' | 'notes';
type OnlineProvider = 'gutenberg' | 'librivox' | 'wikisource' | 'archive';
type BookReaderTheme = 'dark' | 'light' | 'sepia';
type BookPlayMode = 'tts' | 'audio';
type BookFontFamily = 'serif' | 'sans';
type NeuralVoicePref =
  | 'vi-VN-NamMinhNeural'
  | 'vi-VN-HoaiMyNeural'
  | 'en-US-AndrewNeural'
  | 'en-US-AriaNeural'
  | 'auto';

const NEURAL_VOICE_LABELS: Record<NeuralVoicePref, string> = {
  'vi-VN-NamMinhNeural': 'Nam Minh',
  'vi-VN-HoaiMyNeural': 'Hoài My',
  'en-US-AndrewNeural': 'Andrew',
  'en-US-AriaNeural': 'Aria',
  auto: 'Tự động',
};

const BOOK_THEME_KEY = 'mate_book_theme_v1';
const BOOK_FONT_KEY = 'mate_book_font_px_v1';
const BOOK_FONT_FAMILY_KEY = 'mate_book_font_family_v2';
const BOOK_TTS_VOICE_KEY = 'mate_book_tts_voice_v1';

let depsRef: BookStudioDeps | null = null;
let initialized = false;
let isExpanded = false;
let isMinimized = false;
let isFocusMode = false;

let activeNavView: BookNavView = 'shelf';
let activeCategory: BookCategory = 'all';
let curatedSearchQuery = '';
let activeProvider: OnlineProvider = 'gutenberg';
let activeReaderTheme: BookReaderTheme = 'dark';
let readerFontPx = 16;
let readerFontFamily: BookFontFamily = 'sans';

let userBooks: BookItem[] = [];
let highlights: BookHighlight[] = [];
let onlineResults: OnlineSearchResult[] = [];
const runtimeFullBookCache = new Map<string, BookItem>();

let activeBook: BookItem = CURATED_BOOKS[0];
let activeChapterIdx = 0;
let activeParagraphIdx = 0;
const translatedParagraphs = new Map<string, string>();
let lastAiText = '';

// Playback state (Edge Neural TTS & Real MP3 Audiobook)
let playMode: BookPlayMode = 'tts';
let playbackSpeed = 1.0;
let ttsVoicePref: NeuralVoicePref = 'vi-VN-NamMinhNeural';
let isPlaying = false;
let ttsSessionToken = 0;
let ttsAudioEl: HTMLAudioElement | null = null;
let mp3AudioEl: HTMLAudioElement | null = null;
let activeAudioTrackIdx = 0;
let sleepTimerHandle: number | null = null;
let sleepEndMs = 0;
let sleepTickHandle: number | null = null;
let fullTextAbortCtrl: AbortController | null = null;
let audioLoadAbortCtrl: AbortController | null = null;
let onlineLoadAbortCtrl: AbortController | null = null;
let dlStartMs = 0;
let dlTickHandle: number | null = null;
let dlLastProgress: DownloadProgressInfo | null = null;

function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function renderDownloadBarState(): void {
  const bar = document.getElementById('bk-download-bar');
  const stageEl = document.getElementById('bk-download-stage');
  const metaEl = document.getElementById('bk-download-meta');
  const fillEl = document.getElementById('bk-download-fill');
  if (!bar || !dlLastProgress) return;

  const elapsedSec = Math.max(0.1, (Date.now() - dlStartMs) / 1000);
  const p = dlLastProgress;

  if (stageEl) stageEl.textContent = p.stage;

  const parts: string[] = [];
  if (p.percent !== null && p.totalBytes) {
    parts.push(`${p.percent}%`);
    parts.push(`${formatBytesHuman(p.loadedBytes)} / ${formatBytesHuman(p.totalBytes)}`);
  } else if (p.loadedBytes > 0) {
    parts.push(`Đã tải ${formatBytesHuman(p.loadedBytes)}`);
  } else if (p.percent !== null) {
    parts.push(`${p.percent}%`);
  }
  if (p.speedBps > 1024) {
    parts.push(`${formatBytesHuman(p.speedBps)}/s`);
  }
  parts.push(`${elapsedSec.toFixed(1)}s`);
  if (p.etaSec !== null && p.etaSec > 0) {
    parts.push(`Còn ~${p.etaSec}s`);
  }

  if (metaEl) metaEl.textContent = parts.join(' · ');

  if (fillEl) {
    // When server doesn't send Content-Length, smoothly advance fill up to 92% based on bytes / stage
    const visualPct =
      p.percent !== null
        ? Math.max(6, Math.min(100, p.percent))
        : Math.min(92, Math.max(12, Math.round(14 + Math.min(62, p.loadedBytes / 12000) + Math.min(16, elapsedSec * 1.4))));
    fillEl.style.width = `${visualPct}%`;
    fillEl.classList.toggle('is-indeterminate', p.percent === null || p.percent < 100);
  }
}

function beginDownloadProgress(initialStage: string): void {
  dlStartMs = Date.now();
  dlLastProgress = {
    stage: initialStage,
    loadedBytes: 0,
    totalBytes: null,
    percent: 8,
    elapsedMs: 0,
    etaSec: null,
    speedBps: 0,
  };
  const bar = document.getElementById('bk-download-bar');
  if (bar) bar.style.display = 'flex';
  renderDownloadBarState();
  if (dlTickHandle !== null) window.clearInterval(dlTickHandle);
  dlTickHandle = window.setInterval(() => renderDownloadBarState(), 250);
}

function updateDownloadProgress(info: DownloadProgressInfo): void {
  dlLastProgress = info;
  renderDownloadBarState();
}

function endDownloadProgress(): void {
  if (dlTickHandle !== null) {
    window.clearInterval(dlTickHandle);
    dlTickHandle = null;
  }
  dlLastProgress = null;
  const bar = document.getElementById('bk-download-bar');
  if (bar) bar.style.display = 'none';
}

function cancelActiveDownloads(): void {
  if (fullTextAbortCtrl) {
    fullTextAbortCtrl.abort();
    fullTextAbortCtrl = null;
  }
  if (audioLoadAbortCtrl) {
    audioLoadAbortCtrl.abort();
    audioLoadAbortCtrl = null;
  }
  if (onlineLoadAbortCtrl) {
    onlineLoadAbortCtrl.abort();
    onlineLoadAbortCtrl = null;
  }
  endDownloadProgress();
}

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getModal(): HTMLDivElement | null {
  return document.getElementById('book-studio-modal') as HTMLDivElement | null;
}

function ensureModalMounted(): HTMLDivElement | null {
  let modal = getModal();
  if (modal) return modal;
  const host = document.getElementById('book-studio-modal-host');
  if (!host) return null;
  host.innerHTML = bookStudioModalHtml;
  modal = getModal();
  return modal;
}

function getMinimizedPill(): HTMLButtonElement | null {
  return document.getElementById('bk-minimized-pill') as HTMLButtonElement | null;
}

function removeMinimizedPill(): void {
  getMinimizedPill()?.remove();
}

function showMinimizedPill(): void {
  removeMinimizedPill();
  const pill = document.createElement('button');
  pill.id = 'bk-minimized-pill';
  pill.type = 'button';
  pill.title = 'Mở lại Book & Audiobook Studio';
  pill.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
    </svg>
    <span>${escHtml(activeBook.title.slice(0, 26))}${isPlaying ? ' · Đang phát' : ''}</span>
  `;
  pill.addEventListener('click', () => {
    isMinimized = false;
    removeMinimizedPill();
    const modal = getModal();
    if (modal) modal.classList.remove('hidden');
    depsRef?.syncHitboxToRust(true);
  });
  (document.getElementById('app-ui') || document.body).appendChild(pill);
  depsRef?.syncHitboxToRust(true);
}

function applyReaderTheme(theme: BookReaderTheme, persist = true): void {
  activeReaderTheme = theme;
  if (persist) {
    try {
      localStorage.setItem(BOOK_THEME_KEY, theme);
    } catch {
      // ignore
    }
  }
  const modal = getModal();
  if (modal) {
    modal.classList.toggle('bk-theme-dark', theme === 'dark');
    modal.classList.toggle('bk-theme-light', theme === 'light');
    modal.classList.toggle('bk-theme-sepia', theme === 'sepia');
  }
  document.querySelectorAll<HTMLButtonElement>('[data-bk-theme]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.bkTheme === theme);
  });
}

function applyReaderFont(px: number): void {
  readerFontPx = Math.max(13, Math.min(24, Math.round(px)));
  try {
    localStorage.setItem(BOOK_FONT_KEY, String(readerFontPx));
  } catch {
    // ignore
  }
  const article = document.getElementById('bk-reader-article');
  if (article) {
    article.style.setProperty('--bk-font-size', `${readerFontPx}px`);
  }
}

function applyReaderFontFamily(family: BookFontFamily): void {
  readerFontFamily = family;
  try {
    localStorage.setItem(BOOK_FONT_FAMILY_KEY, family);
  } catch {
    // ignore
  }
  const article = document.getElementById('bk-reader-article');
  if (article) {
    article.classList.toggle('bk-font-serif', family === 'serif');
    article.classList.toggle('bk-font-sans', family === 'sans');
  }
  const btn = document.getElementById('btn-bk-font-family');
  if (btn) {
    btn.textContent = family === 'serif' ? 'Serif' : 'Sans';
    btn.classList.toggle('active', family === 'serif');
  }
}

function updateRailCounts(): void {
  const curatedEl = document.getElementById('bk-rail-count-curated');
  const libEl = document.getElementById('bk-rail-count-library');
  const notesEl = document.getElementById('bk-rail-count-notes');
  if (curatedEl) curatedEl.textContent = String(CURATED_BOOKS.length);
  if (libEl) libEl.textContent = String(userBooks.length);
  if (notesEl) notesEl.textContent = String(highlights.length);
  document.querySelectorAll<HTMLButtonElement>('#bk-rail-topics [data-bk-cat]').forEach((btn) => {
    const cat = btn.dataset.bkCat as BookCategory | undefined;
    const countEl = btn.querySelector('.bk-rail-count');
    if (!cat || !countEl) return;
    const n =
      cat === 'all'
        ? CURATED_BOOKS.length
        : CURATED_BOOKS.filter((b) => b.category === cat).length;
    countEl.textContent = String(n);
  });
}

function switchNavView(view: BookNavView): void {
  activeNavView = view;
  const viewMap: Record<BookNavView, string> = {
    shelf: 'bk-view-shelf',
    reader: 'bk-view-reader',
    online: 'bk-view-online',
    library: 'bk-view-library',
    notes: 'bk-view-notes',
  };
  (Object.keys(viewMap) as BookNavView[]).forEach((k) => {
    const el = document.getElementById(viewMap[k]);
    if (el) el.style.display = k === view ? 'flex' : 'none';
  });
  document.querySelectorAll<HTMLButtonElement>('[data-bk-nav]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.bkNav === view);
  });
  if (view === 'shelf') renderDiscoveryShelf();
  if (view === 'library') renderLibraryList();
  if (view === 'notes') renderNotesList();
}

function toggleFocusMode(force?: boolean): void {
  const modal = getModal();
  if (!modal) return;
  isFocusMode = typeof force === 'boolean' ? force : !isFocusMode;
  modal.classList.toggle('bk-focus-mode', isFocusMode);
  document.getElementById('btn-bk-focus')?.classList.toggle('active', isFocusMode);
}

function updatePlayButtonUi(): void {
  const playSvg = document.getElementById('bk-play-icon-play');
  const pauseSvg = document.getElementById('bk-play-icon-pause');
  if (playSvg) playSvg.style.display = isPlaying ? 'none' : 'block';
  if (pauseSvg) pauseSvg.style.display = isPlaying ? 'block' : 'none';
  const eq = document.getElementById('bk-eq-bars');
  if (eq) eq.classList.toggle('is-playing', isPlaying);
  const pill = getMinimizedPill();
  if (pill) {
    const span = pill.querySelector('span');
    if (span) {
      span.textContent = `${activeBook.title.slice(0, 26)}${isPlaying ? ' · Đang phát' : ''}`;
    }
  }
}

function setPlayerStatus(text: string): void {
  const el = document.getElementById('bk-player-status');
  if (el) el.textContent = text;
}

function setPlayerTime(text: string): void {
  const el = document.getElementById('bk-player-time');
  if (el) el.textContent = text;
}

function setSeekPercent(pct: number): void {
  const el = document.getElementById('bk-player-seek') as HTMLInputElement | null;
  if (el && document.activeElement !== el) {
    el.value = String(Math.max(0, Math.min(100, Math.round(pct))));
  }
}

function stopTtsEngineOnly(): void {
  ttsSessionToken++;
  if (ttsAudioEl) {
    try {
      ttsAudioEl.pause();
      ttsAudioEl.src = '';
    } catch {
      // ignore
    }
    ttsAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function stopMp3EngineOnly(): void {
  if (mp3AudioEl) {
    try {
      mp3AudioEl.pause();
    } catch {
      // ignore
    }
  }
}

function stopAllPlayback(): void {
  isPlaying = false;
  stopTtsEngineOnly();
  stopMp3EngineOnly();
  updatePlayButtonUi();
  highlightActiveParagraph(-1);
}

function clearSleepTimer(): void {
  if (sleepTimerHandle !== null) {
    window.clearTimeout(sleepTimerHandle);
    sleepTimerHandle = null;
  }
  if (sleepTickHandle !== null) {
    window.clearInterval(sleepTickHandle);
    sleepTickHandle = null;
  }
  sleepEndMs = 0;
}

function setSleepTimerMinutes(mins: number): void {
  clearSleepTimer();
  if (mins <= 0) return;
  sleepEndMs = Date.now() + mins * 60_000;
  sleepTimerHandle = window.setTimeout(() => {
    stopAllPlayback();
    clearSleepTimer();
    const sel = document.getElementById('bk-sleep-select') as HTMLSelectElement | null;
    if (sel) sel.value = '0';
    setPlayerStatus('[SLEEP TIMER] Đã tự động tạm dừng sách nói theo hẹn giờ.');
  }, mins * 60_000);
  sleepTickHandle = window.setInterval(() => {
    if (!sleepEndMs) return;
    const remMin = Math.max(1, Math.ceil((sleepEndMs - Date.now()) / 60_000));
    if (isPlaying) {
      setPlayerStatus(`Đang phát (${playMode === 'audio' ? 'Audio MP3' : 'Neural TTS'}) · Hẹn tắt sau ${remMin}p`);
    }
  }, 20_000);
}

function persistCurrentProgress(): void {
  saveBookProgress({
    bookId: activeBook.id,
    chapterIdx: activeChapterIdx,
    paragraphIdx: activeParagraphIdx,
    audioTrackIdx: activeAudioTrackIdx,
    audioTimeSec: mp3AudioEl ? Math.floor(mp3AudioEl.currentTime || 0) : 0,
    updatedAt: Date.now(),
  });
}

function highlightActiveParagraph(pIdx: number): void {
  document.querySelectorAll<HTMLElement>('#bk-reader-article .bk-para').forEach((el) => {
    const idx = Number(el.dataset.pIdx);
    const active = idx === pIdx;
    el.classList.toggle('is-speaking', active);
    if (active) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
}

function detectTextLanguage(text: string): BookLanguage {
  const viChars = text.match(/[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/gi);
  if (viChars && viChars.length >= 2) return 'vi';
  return activeBook.language;
}

function resolveNeuralVoice(text: string): { voice: string; lang: BookLanguage; displayName: string } {
  if (ttsVoicePref !== 'auto') {
    const lang: BookLanguage = ttsVoicePref.startsWith('vi-') ? 'vi' : 'en';
    return {
      voice: ttsVoicePref,
      lang,
      displayName: NEURAL_VOICE_LABELS[ttsVoicePref],
    };
  }
  const lang = detectTextLanguage(text);
  if (lang === 'vi') {
    return { voice: 'vi-VN-NamMinhNeural', lang: 'vi', displayName: 'Nam Minh' };
  }
  return { voice: 'en-US-AndrewNeural', lang: 'en', displayName: 'Andrew' };
}

function splitForTtsSafeChunks(text: string, maxChars = 420): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const rawSentences = clean.match(/[^.!?;:。！？]+[.!?;:。！？]*/g) || [clean];
  const chunks: string[] = [];

  const pushWrapped = (segment: string) => {
    let rest = segment.trim();
    while (rest.length > maxChars) {
      let cut = rest.lastIndexOf(', ', maxChars);
      if (cut < maxChars * 0.45) cut = rest.lastIndexOf(' ', maxChars);
      if (cut < maxChars * 0.35) cut = maxChars;
      const head = rest.slice(0, cut + 1).trim();
      if (head) chunks.push(head);
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) chunks.push(rest);
  };

  let buf = '';
  for (const s of rawSentences) {
    const piece = s.trim();
    if (!piece) continue;
    if (piece.length > maxChars) {
      if (buf) {
        chunks.push(buf);
        buf = '';
      }
      pushWrapped(piece);
    } else if ((buf ? `${buf} ${piece}` : piece).length > maxChars) {
      if (buf) chunks.push(buf);
      buf = piece;
    } else {
      buf = buf ? `${buf} ${piece}` : piece;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

async function requestNeuralTtsDataUri(
  chunk: string,
  voice: string
): Promise<{ uri: string | null; err?: string }> {
  try {
    const uri = await invoke<string>('fetch_edge_neural_tts_audio', {
      text: chunk,
      voice,
      rate: '+0%',
      pitch: '+0Hz',
    });
    return uri && uri.length > 64 ? { uri } : { uri: null, err: 'Không nhận được dữ liệu MP3 từ Edge Neural' };
  } catch (e) {
    return { uri: null, err: e instanceof Error ? e.message : String(e) };
  }
}

async function requestFallbackGoogleTtsUri(chunk: string, lang: BookLanguage): Promise<string | null> {
  const cmd = lang === 'vi' ? 'fetch_vietnamese_tts_audio' : 'fetch_english_tts_audio';
  try {
    const uri = await invoke<string>(cmd, { text: chunk });
    return uri && uri.length > 40 ? uri : null;
  } catch {
    return null;
  }
}

async function playAudioDataUri(dataUri: string, token: number): Promise<boolean> {
  if (token !== ttsSessionToken || !isPlaying) return false;
  return new Promise<boolean>((resolve) => {
    const audio = new Audio(dataUri);
    audio.playbackRate = playbackSpeed;
    // Preserve natural timbre when speeding up / slowing down
    const extAudio = audio as HTMLAudioElement & { preservesPitch?: boolean };
    if ('preservesPitch' in extAudio) {
      extAudio.preservesPitch = true;
    }
    ttsAudioEl = audio;
    audio.onended = () => {
      if (ttsAudioEl === audio) ttsAudioEl = null;
      resolve(true);
    };
    audio.onerror = () => {
      if (ttsAudioEl === audio) ttsAudioEl = null;
      resolve(false);
    };
    void audio.play().catch(() => {
      if (ttsAudioEl === audio) ttsAudioEl = null;
      resolve(false);
    });
  });
}

async function speakViaBrowserFallback(chunk: string, lang: BookLanguage): Promise<void> {
  await new Promise<void>((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(chunk);
      utt.lang = lang === 'vi' ? 'vi-VN' : 'en-US';
      utt.rate = playbackSpeed;
      utt.onend = () => resolve();
      utt.onerror = () => resolve();
      window.speechSynthesis.speak(utt);
    } catch {
      resolve();
    }
  });
}

async function speakSingleTextBlock(
  text: string,
  token: number,
  chapterLabel = ''
): Promise<boolean> {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return true;
  const resolved = resolveNeuralVoice(clean);
  // Edge Neural TTS handles natural multi-sentence 420-char chunks smoothly with emotional cadence
  const chunks = splitForTtsSafeChunks(clean, 420);
  if (chunks.length === 0) return true;

  // Prefetch 2 chunks ahead so playback transitions are continuous (0ms gap)
  const prefetched = new Map<number, Promise<{ uri: string | null; err?: string }>>();
  const ensurePrefetch = (idx: number) => {
    if (idx < chunks.length && !prefetched.has(idx)) {
      prefetched.set(idx, requestNeuralTtsDataUri(chunks[idx], resolved.voice));
    }
  };

  ensurePrefetch(0);
  ensurePrefetch(1);

  for (let i = 0; i < chunks.length; i++) {
    if (token !== ttsSessionToken || !isPlaying) return false;
    ensurePrefetch(i + 1);
    ensurePrefetch(i + 2);

    const neuralRes = await (prefetched.get(i) || requestNeuralTtsDataUri(chunks[i], resolved.voice));
    prefetched.delete(i);
    if (token !== ttsSessionToken || !isPlaying) return false;

    if (neuralRes.uri) {
      if (chapterLabel) {
        setPlayerStatus(`${resolved.displayName} (Neural) · ${chapterLabel}`);
      }
      const ok = await playAudioDataUri(neuralRes.uri, token);
      if (token !== ttsSessionToken || !isPlaying) return false;
      if (ok) continue;
    }

    // Fallback 1: cross-platform Google TTS (honestly report fallback instead of pretending Neural!)
    const reasonShort = neuralRes.err ? ` (${neuralRes.err.slice(0, 48)})` : '';
    setPlayerStatus(`[Dự phòng Google TTS]${reasonShort}${chapterLabel ? ` · ${chapterLabel}` : ''}`);
    const fallbackPieces = splitForTtsSafeChunks(chunks[i], 168);
    for (const sub of fallbackPieces) {
      if (token !== ttsSessionToken || !isPlaying) return false;
      const gUri = await requestFallbackGoogleTtsUri(sub, resolved.lang);
      if (token !== ttsSessionToken || !isPlaying) return false;
      if (gUri) {
        const ok = await playAudioDataUri(gUri, token);
        if (token !== ttsSessionToken || !isPlaying) return false;
        if (ok) continue;
      }
      // Fallback 2: browser speechSynthesis
      await speakViaBrowserFallback(sub, resolved.lang);
    }
  }
  return token === ttsSessionToken && isPlaying;
}

async function runTtsLoop(startParagraphIdx: number): Promise<void> {
  stopDuckVoiceTts();
  stopMp3EngineOnly();
  stopTtsEngineOnly();

  const chapter = activeBook.chapters[activeChapterIdx];
  if (!chapter || chapter.paragraphs.length === 0) {
    setPlayerStatus('Chương này chưa có nội dung chữ để đọc.');
    return;
  }

  playMode = 'tts';
  syncPlayModeButtons();
  isPlaying = true;
  const myToken = ++ttsSessionToken;
  activeParagraphIdx = Math.max(0, Math.min(chapter.paragraphs.length - 1, startParagraphIdx));
  updatePlayButtonUi();

  while (myToken === ttsSessionToken && isPlaying) {
    const ch = activeBook.chapters[activeChapterIdx];
    if (!ch) break;
    if (activeParagraphIdx >= ch.paragraphs.length) {
      if (activeChapterIdx + 1 < activeBook.chapters.length) {
        activeChapterIdx += 1;
        activeParagraphIdx = 0;
        renderActiveChapter();
        persistCurrentProgress();
        continue;
      } else {
        isPlaying = false;
        updatePlayButtonUi();
        highlightActiveParagraph(-1);
        setPlayerStatus('Đã đọc xong toàn bộ cuốn sách.');
        break;
      }
    }

    const totalP = ch.paragraphs.length;
    const paraText = ch.paragraphs[activeParagraphIdx];
    const voiceInfo = resolveNeuralVoice(paraText);
    highlightActiveParagraph(activeParagraphIdx);
    setPlayerStatus(`${voiceInfo.displayName} (Neural) · ${ch.title}`);
    setPlayerTime(`Đoạn ${activeParagraphIdx + 1} / ${totalP}`);
    setSeekPercent(((activeParagraphIdx + 1) / Math.max(1, totalP)) * 100);
    persistCurrentProgress();

    const ok = await speakSingleTextBlock(paraText, myToken, ch.title);
    if (!ok || myToken !== ttsSessionToken || !isPlaying) break;
    activeParagraphIdx += 1;
  }
}

function ensureMp3AudioEl(): HTMLAudioElement {
  if (!mp3AudioEl) {
    mp3AudioEl = new Audio();
    mp3AudioEl.addEventListener('timeupdate', () => {
      if (!mp3AudioEl || playMode !== 'audio') return;
      const dur = mp3AudioEl.duration || 0;
      const cur = mp3AudioEl.currentTime || 0;
      setPlayerTime(`${formatSec(cur)} / ${formatSec(dur)}`);
      if (dur > 0) setSeekPercent((cur / dur) * 100);
    });
    mp3AudioEl.addEventListener('ended', () => {
      if (playMode !== 'audio') return;
      const tracks = activeBook.audioTracks || [];
      if (activeAudioTrackIdx + 1 < tracks.length) {
        activeAudioTrackIdx += 1;
        void playAudioTrack(activeAudioTrackIdx, 0);
      } else {
        isPlaying = false;
        updatePlayButtonUi();
        setPlayerStatus('Đã phát hết danh sách chương Audio.');
      }
    });
    mp3AudioEl.addEventListener('error', () => {
      if (playMode !== 'audio') return;
      isPlaying = false;
      updatePlayButtonUi();
      setPlayerStatus('[LỖI] Không phát được luồng Audio MP3 này. Thử chuyển chương hoặc dùng chế độ TTS.');
    });
  }
  return mp3AudioEl;
}

async function playAudioTrack(trackIdx: number, startSec = 0): Promise<void> {
  const tracks = activeBook.audioTracks || [];
  if (tracks.length === 0) {
    setPlayerStatus('Cuốn này chưa nạp Audio MP3. Bấm "Nạp Audio Thật" hoặc dùng giọng đọc Neural TTS.');
    return;
  }

  stopDuckVoiceTts();
  stopTtsEngineOnly();
  playMode = 'audio';
  syncPlayModeButtons();

  activeAudioTrackIdx = Math.max(0, Math.min(tracks.length - 1, trackIdx));
  const track = tracks[activeAudioTrackIdx];
  const sel = document.getElementById('bk-audio-track-select') as HTMLSelectElement | null;
  if (sel) sel.value = String(activeAudioTrackIdx);

  const audio = ensureMp3AudioEl();
  if (audio.src !== track.url) {
    audio.src = track.url;
  }
  audio.playbackRate = playbackSpeed;
  if (startSec > 0) {
    try {
      audio.currentTime = startSec;
    } catch {
      // ignore before metadata loaded
    }
  }

  isPlaying = true;
  updatePlayButtonUi();
  setPlayerStatus(`Đang phát Audio · ${track.title}`);
  try {
    await audio.play();
    persistCurrentProgress();
  } catch {
    isPlaying = false;
    updatePlayButtonUi();
    setPlayerStatus('Trình duyệt tạm chặn tự phát. Bấm lại nút Play để nghe.');
  }
}

function syncPlayModeButtons(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-bk-play-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.bkPlayMode === playMode);
  });
}

function getBookWordCountAndMinutes(book: BookItem): { words: number; minutes: number } {
  const words = book.chapters.reduce(
    (acc, ch) => acc + ch.paragraphs.join(' ').split(/\s+/).filter(Boolean).length,
    0
  );
  return { words, minutes: Math.max(1, Math.round(words / 155)) };
}

function getFilteredCuratedBooks(): BookItem[] {
  const q = curatedSearchQuery.trim().toLowerCase();
  return CURATED_BOOKS.map((b) => runtimeFullBookCache.get(b.id) || b).filter((b) => {
    if (activeCategory !== 'all' && b.category !== activeCategory) return false;
    if (!q) return true;
    const hay = `${b.title} ${b.subtitle || ''} ${b.author} ${BOOK_CATEGORY_LABELS[b.category]}`.toLowerCase();
    return hay.includes(q);
  });
}

function buildCoverGradient(accent: string): string {
  return `linear-gradient(155deg, ${accent} 0%, color-mix(in srgb, ${accent} 60%, #090d1a) 100%)`;
}

function renderDiscoveryShelf(): void {
  const heroEl = document.getElementById('bk-hero-spotlight');
  const gridEl = document.getElementById('bk-shelf-grid');
  const headEl = document.getElementById('bk-shelf-heading');
  const subEl = document.getElementById('bk-shelf-sub');
  const allProgress = loadAllBookProgress();

  const filtered = getFilteredCuratedBooks();
  const featured =
    filtered.find((b) => b.id === activeBook.id) || filtered[0] || CURATED_BOOKS[0];

  if (heroEl && featured) {
    const stats = getBookWordCountAndMinutes(featured);
    const catLabel = BOOK_CATEGORY_LABELS[featured.category];
    const hasSaved = Boolean(allProgress[featured.id]);
    const voiceLabel = NEURAL_VOICE_LABELS[ttsVoicePref];
    heroEl.innerHTML = `
      <div class="bk-cover-3d is-hero" style="background: ${escHtml(buildCoverGradient(featured.coverAccent))};">
        <span class="bk-cover-cat">${escHtml(catLabel)}</span>
        <div class="bk-cover-name">${escHtml(featured.title)}</div>
        <div class="bk-cover-author">${escHtml(featured.author)}</div>
      </div>
      <div class="bk-hero-info">
        <div class="bk-hero-eyebrow">
          <span>${hasSaved ? 'TIẾP TỤC ĐỌC & NGHE' : 'ĐỀ XUẤT HÔM NAY'}</span>
          <span>·</span>
          <span>${escHtml(catLabel)}</span>
        </div>
        <h2 class="bk-hero-title">${escHtml(featured.title)}</h2>
        <div class="bk-hero-meta">${escHtml(featured.author)}${featured.year ? ` · ${escHtml(featured.year)}` : ''} · ${featured.chapters.length} chương · ~${stats.words.toLocaleString()} chữ (~${stats.minutes} phút nghe)</div>
        <div class="bk-hero-desc">${escHtml(featured.summaryVi)}</div>
        <div class="bk-hero-actions">
          <button id="btn-bk-hero-listen" class="bk-btn-primary" type="button">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>
            <span>Nghe Giọng ${escHtml(voiceLabel)}</span>
          </button>
          <button id="btn-bk-hero-read" class="bk-btn-subtle" type="button">Mở Phòng Đọc</button>
        </div>
      </div>
    `;
    document.getElementById('btn-bk-hero-read')?.addEventListener('click', () => {
      const target = runtimeFullBookCache.get(featured.id) || featured;
      openBook(target, true);
    });
    document.getElementById('btn-bk-hero-listen')?.addEventListener('click', () => {
      const target = runtimeFullBookCache.get(featured.id) || featured;
      openBook(target, true);
      void runTtsLoop(activeParagraphIdx);
    });
  }

  if (headEl) {
    headEl.textContent =
      activeCategory === 'all'
        ? `Tủ Sách Tinh Hoa (${filtered.length} cuốn)`
        : `${BOOK_CATEGORY_LABELS[activeCategory]} (${filtered.length} cuốn)`;
  }
  if (subEl) {
    subEl.textContent = curatedSearchQuery.trim()
      ? `Đang lọc theo "${curatedSearchQuery.trim()}"`
      : 'Bấm vào bìa sách để đọc hoặc bấm nút Play trên bìa để nghe ngay bằng giọng Neural';
  }

  if (!gridEl) return;
  if (filtered.length === 0) {
    gridEl.innerHTML =
      '<div class="bk-status-line" style="grid-column: 1 / -1; padding: 14px 4px;">Không có cuốn sách nào khớp từ khóa lọc hiện tại.</div>';
    return;
  }

  gridEl.innerHTML = filtered
    .map((b) => {
      const stats = getBookWordCountAndMinutes(b);
      const prog = allProgress[b.id];
      const pct = prog
        ? Math.min(100, Math.round(((prog.chapterIdx + 1) / Math.max(1, b.chapters.length)) * 100))
        : 0;
      const catLabel = BOOK_CATEGORY_LABELS[b.category];
      return `
        <div class="bk-shelf-card ${b.id === activeBook.id ? 'active' : ''}" role="button" tabindex="0" data-shelf-open="${escHtml(b.id)}">
          <div class="bk-cover-3d is-grid" style="background: ${escHtml(buildCoverGradient(b.coverAccent))};">
            <span class="bk-cover-cat">${escHtml(catLabel)}</span>
            <div class="bk-cover-name">${escHtml(b.title)}</div>
            <div class="bk-cover-author">${escHtml(b.author)}</div>
            <button class="bk-cover-play-fab" type="button" data-shelf-listen="${escHtml(b.id)}" title="Nghe sách nói ngay">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>
            </button>
          </div>
          <div class="bk-shelf-card-title">${escHtml(b.title)}</div>
          <div class="bk-shelf-card-meta">
            <span>${b.chapters.length} chương · ~${stats.minutes}p</span>
            <span>${b.archiveAudioId ? 'MP3 + Neural' : 'Neural VI'}</span>
          </div>
          <div class="bk-shelf-card-foot">
            <div class="bk-shelf-mini-prog"><span style="width: ${pct}%;"></span></div>
          </div>
        </div>
      `;
    })
    .join('');

  gridEl.querySelectorAll<HTMLElement>('[data-shelf-open]').forEach((card) => {
    const openCard = (autoListen: boolean) => {
      const id = card.dataset.shelfOpen;
      const base = CURATED_BOOKS.find((x) => x.id === id);
      if (!base) return;
      const cached = runtimeFullBookCache.get(base.id) || base;
      openBook(cached, true);
      if (autoListen) {
        void runTtsLoop(activeParagraphIdx);
      }
    };
    card.addEventListener('click', (ev) => {
      const playBtn = (ev.target as HTMLElement).closest('[data-shelf-listen]');
      openCard(Boolean(playBtn));
    });
    card.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        openCard(false);
      }
    });
  });
}

function setActiveCategory(cat: BookCategory): void {
  activeCategory = cat;
  document.querySelectorAll<HTMLButtonElement>('[data-bk-cat]').forEach((b) => {
    b.classList.toggle('active', b.dataset.bkCat === cat);
  });
  switchNavView('shelf');
}

function renderLibraryList(): void {
  updateRailCounts();
  const container = document.getElementById('bk-library-list');
  if (!container) return;
  if (userBooks.length === 0) {
    container.innerHTML =
      '<div class="bk-status-line" style="grid-column: 1 / -1; padding: 8px 2px;">Tủ sách cá nhân đang trống. Hãy kéo thả file .EPUB / .TXT / .MD ở khung trên hoặc bấm "Lưu Tủ" khi đang đọc sách.</div>';
    return;
  }

  container.innerHTML = userBooks
    .map((b) => {
      const isActive = b.id === activeBook.id;
      const stats = getBookWordCountAndMinutes(b);
      return `
        <div class="bk-card ${isActive ? 'active' : ''}" data-open-user-book="${escHtml(b.id)}">
          <span class="bk-card-spine" style="background: ${escHtml(b.coverAccent || '#2563eb')};"></span>
          <div class="bk-card-body">
            <div class="bk-card-title">${escHtml(b.title)}</div>
            <div class="bk-card-meta">${escHtml(b.author)} · ${b.chapters.length} chương · ~${stats.minutes} phút nghe</div>
          </div>
          <button class="bk-icon-btn bk-icon-btn-close" type="button" data-del-user-book="${escHtml(b.id)}" title="Xóa sách khỏi tủ">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll<HTMLElement>('[data-open-user-book]').forEach((card) => {
    card.addEventListener('click', (ev) => {
      if ((ev.target as HTMLElement).closest('[data-del-user-book]')) return;
      const found = userBooks.find((x) => x.id === card.dataset.openUserBook);
      if (found) openBook(found, true);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-del-user-book]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.delUserBook;
      if (!id) return;
      await deleteUserBook(id);
      userBooks = userBooks.filter((x) => x.id !== id);
      renderLibraryList();
    });
  });
}

function renderNotesList(): void {
  updateRailCounts();
  const listEl = document.getElementById('bk-notes-list');
  const countEl = document.getElementById('bk-notes-count');
  if (countEl) countEl.textContent = `${highlights.length} trích dẫn đã lưu`;
  if (!listEl) return;

  if (highlights.length === 0) {
    listEl.innerHTML =
      '<div class="bk-status-line" style="padding: 8px 2px;">Chưa có trích dẫn nào. Khi đọc sách, đưa chuột vào bất kỳ đoạn văn tâm đắc nào rồi bấm "Lưu trích dẫn".</div>';
    return;
  }

  listEl.innerHTML = highlights
    .map(
      (h) => `
      <div class="bk-card" style="cursor: default;">
        <span class="bk-card-spine" style="background: #f59e0b;"></span>
        <div class="bk-card-body">
          <div class="bk-card-title">${escHtml(h.bookTitle)}</div>
          <div class="bk-card-meta">${escHtml(h.chapterTitle)}</div>
          <div class="bk-quote-text">"${escHtml(h.text)}"</div>
        </div>
        <button class="bk-icon-btn bk-icon-btn-close" type="button" data-del-hl="${escHtml(h.id)}" title="Xóa trích dẫn">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
    `
    )
    .join('');

  listEl.querySelectorAll<HTMLButtonElement>('[data-del-hl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.delHl;
      highlights = highlights.filter((x) => x.id !== id);
      saveBookHighlights(highlights);
      renderNotesList();
    });
  });
}

function renderOnlineResults(): void {
  const container = document.getElementById('bk-online-results');
  if (!container) return;
  if (onlineResults.length === 0) {
    container.innerHTML = '';
    return;
  }
  const accentMap: Record<OnlineProvider, string> = {
    gutenberg: '#2563eb',
    librivox: '#ea580c',
    wikisource: '#0f766e',
    archive: '#7c3aed',
  };

  container.innerHTML = onlineResults
    .map(
      (r, idx) => `
      <button class="bk-card" type="button" data-open-online-idx="${idx}">
        <span class="bk-card-spine" style="background: ${accentMap[r.source]};"></span>
        <div class="bk-card-body">
          <div class="bk-card-title">${escHtml(r.title)}</div>
          <div class="bk-card-meta">${escHtml(r.author)} · ${escHtml(r.subtitle)}</div>
        </div>
      </button>
    `
    )
    .join('');

  container.querySelectorAll<HTMLButtonElement>('[data-open-online-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.openOnlineIdx);
      const item = onlineResults[idx];
      if (item) void openOnlineSearchResult(item);
    });
  });
}

async function runOnlineSearch(): Promise<void> {
  const input = document.getElementById('bk-online-query') as HTMLInputElement | null;
  const statusEl = document.getElementById('bk-online-status');
  const query = input?.value.trim() || '';

  if (statusEl) statusEl.textContent = `Đang tìm trên ${activeProvider.toUpperCase()}...`;
  try {
    if (activeProvider === 'gutenberg') {
      onlineResults = await searchGutenbergBooks(query || 'economics');
    } else if (activeProvider === 'librivox') {
      onlineResults = await searchLibriVoxAudiobooks(query || 'Meditations');
    } else if (activeProvider === 'wikisource') {
      onlineResults = await searchWikisourceVi(query || 'Việt Nam sử lược');
    } else {
      onlineResults = await searchArchiveAudiobooks(query || 'psychology');
    }

    if (statusEl) {
      statusEl.textContent =
        onlineResults.length > 0
          ? `Tìm thấy ${onlineResults.length} đầu sách. Bấm vào cuốn bất kỳ để nạp đọc và nghe.`
          : 'Không tìm thấy kết quả khớp. Hãy thử từ khóa ngắn hoặc tiếng Anh.';
    }
    renderOnlineResults();
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = `[LỖI MẠNG] Không kết nối được nguồn ${activeProvider}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
}

async function openOnlineSearchResult(item: OnlineSearchResult): Promise<void> {
  const statusEl = document.getElementById('bk-online-status');
  cancelActiveDownloads();
  const ctrl = new AbortController();
  onlineLoadAbortCtrl = ctrl;
  if (statusEl) statusEl.textContent = `Đang tải nội dung "${item.title}"...`;
  beginDownloadProgress(`Đang tải "${item.title}"...`);

  try {
    if (item.source === 'gutenberg' && item.gutenbergId) {
      const raw = await fetchGutenbergFullText(
        item.gutenbergId,
        item.textUrl,
        ctrl.signal,
        updateDownloadProgress
      );
      if (ctrl.signal.aborted) return;
      const chapters = splitRawTextIntoChapters(raw, item.title);
      const book: BookItem = {
        id: item.id,
        title: item.title,
        author: item.author,
        language: item.language,
        category: 'selfhelp',
        source: 'gutenberg',
        coverAccent: '#2563eb',
        summaryVi: `Sách chữ đầy đủ từ Project Gutenberg (${chapters.length} chương). Hỗ trợ đọc, dịch Việt, Vịt AI tóm tắt và nghe Neural TTS.`,
        keyTakeawaysVi: [],
        chapters,
        gutenbergId: item.gutenbergId,
        librivoxQuery: item.title,
        sourceUrl: item.sourceUrl,
      };
      runtimeFullBookCache.set(book.id, book);
      endDownloadProgress();
      openBook(book, true);
      if (statusEl) statusEl.textContent = `Đã nạp ${chapters.length} chương từ Project Gutenberg.`;
      return;
    }

    if (item.source === 'wikisource' && item.wikisourceTitle) {
      const raw = await fetchWikisourceViContent(
        item.wikisourceTitle,
        ctrl.signal,
        updateDownloadProgress
      );
      if (ctrl.signal.aborted) return;
      const chapters = splitRawTextIntoChapters(raw, item.title);
      const book: BookItem = {
        id: item.id,
        title: item.title,
        author: item.author,
        language: 'vi',
        category: 'biographies',
        source: 'wikisource',
        coverAccent: '#0f766e',
        summaryVi: `Tác phẩm tiếng Việt từ Wikisource (${chapters.length} phần). Bấm Play để nghe giọng Hoài My / Nam Minh.`,
        keyTakeawaysVi: [],
        chapters,
        wikisourceTitle: item.wikisourceTitle,
        sourceUrl: item.sourceUrl,
      };
      runtimeFullBookCache.set(book.id, book);
      endDownloadProgress();
      openBook(book, true);
      if (statusEl) statusEl.textContent = `Đã nạp ${chapters.length} phần từ Wikisource Tiếng Việt.`;
      return;
    }

    if (item.source === 'librivox') {
      const tracks = item.audioTracks || [];
      const book: BookItem = {
        id: item.id,
        title: item.title,
        author: item.author,
        language: item.language,
        category: 'selfhelp',
        source: 'librivox',
        coverAccent: '#ea580c',
        summaryVi: `Sách nói giọng người thật từ LibriVox (${tracks.length} chương audio MP3).`,
        keyTakeawaysVi: [],
        chapters: [
          {
            id: 'lv-overview',
            title: 'Danh sách chương Sách Nói (LibriVox)',
            paragraphs:
              tracks.length > 0
                ? tracks.map(
                    (t, i) =>
                      `Chương ${i + 1}: ${t.title}${t.durationSec ? ` (${formatSec(t.durationSec)})` : ''}${t.reader ? ` — Người đọc: ${t.reader}` : ''}`
                  )
                : ['Không tìm thấy link MP3 trực tiếp cho đầu sách này.'],
          },
        ],
        audioTracks: tracks,
        sourceUrl: item.sourceUrl,
      };
      runtimeFullBookCache.set(book.id, book);
      endDownloadProgress();
      openBook(book, true);
      if (tracks.length > 0) {
        void playAudioTrack(0, 0);
      }
      if (statusEl) statusEl.textContent = `Đã nạp ${tracks.length} chương Sách Nói LibriVox.`;
      return;
    }

    if (item.source === 'archive' && item.archiveIdentifier) {
      const tracks = await fetchArchiveAudioTracks(
        item.archiveIdentifier,
        ctrl.signal,
        updateDownloadProgress
      );
      if (ctrl.signal.aborted) return;
      const book: BookItem = {
        id: item.id,
        title: item.title,
        author: item.author,
        language: item.language,
        category: 'selfhelp',
        source: 'archive',
        coverAccent: '#7c3aed',
        summaryVi: `Sách nói từ Internet Archive (${tracks.length} bản ghi MP3).`,
        keyTakeawaysVi: [],
        chapters: [
          {
            id: 'ia-overview',
            title: 'Danh sách bản ghi âm (Internet Archive)',
            paragraphs:
              tracks.length > 0
                ? tracks.map(
                    (t, i) =>
                      `Track ${i + 1}: ${t.title}${t.durationSec ? ` (${formatSec(t.durationSec)})` : ''}`
                  )
                : ['Bản ghi này không có file MP3 mở trực tiếp.'],
          },
        ],
        audioTracks: tracks,
        sourceUrl: item.sourceUrl,
      };
      runtimeFullBookCache.set(book.id, book);
      endDownloadProgress();
      openBook(book, true);
      if (tracks.length > 0) {
        void playAudioTrack(0, 0);
      }
      if (statusEl) statusEl.textContent = `Đã nạp ${tracks.length} track MP3 từ Internet Archive.`;
    }
  } catch (err) {
    if (ctrl.signal.aborted || isAbortError(err)) {
      if (statusEl) statusEl.textContent = 'Đã dừng tải sách.';
      setPlayerStatus('Đã dừng tải sách.');
    } else if (statusEl) {
      statusEl.textContent = `[LỖI] ${err instanceof Error ? err.message : String(err)}`;
    }
  } finally {
    if (onlineLoadAbortCtrl === ctrl) {
      onlineLoadAbortCtrl = null;
      endDownloadProgress();
    }
  }
}

function renderAudioTracksBar(): void {
  const bar = document.getElementById('bk-audio-tracks-bar');
  const sel = document.getElementById('bk-audio-track-select') as HTMLSelectElement | null;
  const info = document.getElementById('bk-audio-track-info');
  const tracks = activeBook.audioTracks || [];
  if (!bar || !sel) return;

  if (tracks.length === 0) {
    bar.style.display = 'none';
    return;
  }

  bar.style.display = 'flex';
  sel.innerHTML = tracks
    .map(
      (t, i) =>
        `<option value="${i}" ${i === activeAudioTrackIdx ? 'selected' : ''}>${i + 1}. ${escHtml(t.title)}${t.durationSec ? ` (${formatSec(t.durationSec)})` : ''}</option>`
    )
    .join('');
  if (info) info.textContent = `${tracks.length} chương MP3`;
}

function renderActiveChapter(): void {
  const chSel = document.getElementById('bk-chapter-select') as HTMLSelectElement | null;
  const article = document.getElementById('bk-reader-article');
  const takeawaysBox = document.getElementById('bk-takeaways-box');
  if (!article) return;

  if (chSel) {
    chSel.innerHTML = activeBook.chapters
      .map(
        (c, i) =>
          `<option value="${i}" ${i === activeChapterIdx ? 'selected' : ''}>${i + 1}. ${escHtml(c.title.slice(0, 48))}</option>`
      )
      .join('');
  }

  if (takeawaysBox) {
    if (activeChapterIdx === 0 && activeBook.keyTakeawaysVi.length > 0) {
      takeawaysBox.style.display = 'block';
      takeawaysBox.innerHTML = `
        <div class="bk-takeaways-title">Ý Cốt Lõi Giá Trị Nhất</div>
        <ul class="bk-takeaways-list">
          ${activeBook.keyTakeawaysVi.map((k) => `<li>${escHtml(k)}</li>`).join('')}
        </ul>
      `;
    } else {
      takeawaysBox.style.display = 'none';
    }
  }

  const chapter = activeBook.chapters[activeChapterIdx];
  if (!chapter) {
    article.innerHTML = '<p>Không có dữ liệu chương này.</p>';
    return;
  }

  article.innerHTML = `
    <div class="bk-chapter-heading">${escHtml(chapter.title)}</div>
    ${chapter.paragraphs
      .map((p, idx) => {
        const transKey = `${activeBook.id}:${activeChapterIdx}:${idx}`;
        const viTrans = translatedParagraphs.get(transKey);
        return `
          <div class="bk-para ${isPlaying && playMode === 'tts' && idx === activeParagraphIdx ? 'is-speaking' : ''}" data-p-idx="${idx}">
            <div>${escHtml(p)}</div>
            ${viTrans ? `<div class="bk-para-vi">${escHtml(viTrans)}</div>` : ''}
            <div class="bk-para-actions">
              <button class="bk-para-mini-btn" type="button" data-para-act="speak" data-p-idx="${idx}">Nghe từ đây</button>
              ${activeBook.language === 'en' ? `<button class="bk-para-mini-btn" type="button" data-para-act="translate" data-p-idx="${idx}">Dịch Việt</button>` : ''}
              <button class="bk-para-mini-btn" type="button" data-para-act="highlight" data-p-idx="${idx}">Lưu trích dẫn</button>
            </div>
          </div>
        `;
      })
      .join('')}
  `;

  article.querySelectorAll<HTMLElement>('.bk-para').forEach((el) => {
    el.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-para-act]');
      const idx = Number(el.dataset.pIdx || 0);
      if (btn) {
        const act = btn.dataset.paraAct;
        if (act === 'speak') {
          void runTtsLoop(idx);
        } else if (act === 'translate') {
          void translateSingleParagraph(idx);
        } else if (act === 'highlight') {
          addParagraphHighlight(idx);
        }
        return;
      }
      activeParagraphIdx = idx;
      if (isPlaying && playMode === 'tts') {
        void runTtsLoop(idx);
      } else {
        highlightActiveParagraph(idx);
        setPlayerTime(`Đoạn ${idx + 1} / ${chapter.paragraphs.length}`);
        setSeekPercent(((idx + 1) / Math.max(1, chapter.paragraphs.length)) * 100);
      }
    });
  });

  const scroll = document.getElementById('bk-reader-scroll');
  if (scroll) scroll.scrollTop = 0;

  if (playMode === 'tts') {
    setPlayerTime(`Đoạn ${Math.min(activeParagraphIdx + 1, chapter.paragraphs.length)} / ${chapter.paragraphs.length}`);
  }
}

function openBook(book: BookItem, enterReader = true): void {
  cancelActiveDownloads();
  stopAllPlayback();
  activeBook = book;

  const savedProgress = loadAllBookProgress()[book.id];
  activeChapterIdx = savedProgress
    ? Math.max(0, Math.min(book.chapters.length - 1, savedProgress.chapterIdx))
    : 0;
  activeParagraphIdx = savedProgress ? Math.max(0, savedProgress.paragraphIdx) : 0;
  activeAudioTrackIdx = savedProgress ? Math.max(0, savedProgress.audioTrackIdx) : 0;

  const titleEl = document.getElementById('bk-active-title');
  const catPillEl = document.getElementById('bk-active-cat-pill');
  const authorEl = document.getElementById('bk-active-author');
  const langEl = document.getElementById('bk-active-lang');
  const swatchEl = document.getElementById('bk-cover-swatch');
  const miniCoverEl = document.getElementById('bk-player-cover-mini');
  const btnLoadFull = document.getElementById('btn-bk-load-full');
  const btnLoadAudio = document.getElementById('btn-bk-load-audio');

  const stats = getBookWordCountAndMinutes(book);
  const accentBg = buildCoverGradient(book.coverAccent || '#4f46e5');

  if (titleEl) titleEl.textContent = book.title;
  if (catPillEl) catPillEl.textContent = BOOK_CATEGORY_LABELS[book.category] || 'Tri thức';
  if (authorEl) {
    authorEl.textContent = `${book.author}${book.year ? ` · ${book.year}` : ''} · ${book.chapters.length} chương · ~${stats.words.toLocaleString()} chữ (~${stats.minutes} phút nghe)`;
  }
  if (langEl) langEl.textContent = book.language === 'vi' ? 'VI' : 'EN';
  if (swatchEl) swatchEl.style.background = accentBg;
  if (miniCoverEl) miniCoverEl.style.background = accentBg;

  if (btnLoadFull) {
    const alreadyHasOriginal = book.chapters.some((c) => c.id.startsWith('orig-'));
    const canFetchFull =
      Boolean(book.gutenbergId || book.wikisourceTitle || book.enWikisourceTitle) &&
      !alreadyHasOriginal &&
      book.chapters.length <= 6;
    btnLoadFull.style.display = canFetchFull ? 'inline-flex' : 'none';
    btnLoadFull.classList.remove('is-danger');
    btnLoadFull.textContent = 'Tải Toàn Văn Gốc';
  }
  if (btnLoadAudio) {
    const canFetchAudio =
      Boolean(book.archiveAudioId || book.librivoxQuery) &&
      !(book.audioTracks && book.audioTracks.length > 0);
    btnLoadAudio.style.display = canFetchAudio ? 'inline-flex' : 'none';
    btnLoadAudio.classList.remove('is-danger');
    btnLoadAudio.textContent = 'Nạp Audio Thật';
  }

  const aiDrawer = document.getElementById('bk-ai-drawer');
  if (aiDrawer) aiDrawer.style.display = 'none';

  renderLibraryList();
  renderAudioTracksBar();
  renderActiveChapter();
  if (enterReader) {
    switchNavView('reader');
  } else {
    renderDiscoveryShelf();
  }

  if (book.audioTracks && book.audioTracks.length > 0 && book.source === 'librivox') {
    playMode = 'audio';
  } else {
    playMode = 'tts';
  }
  syncPlayModeButtons();
  const voiceLabel = NEURAL_VOICE_LABELS[ttsVoicePref];
  setPlayerStatus(`${book.title} · Sẵn sàng đọc giọng ${voiceLabel}`);
}

function addParagraphHighlight(pIdx: number): void {
  const ch = activeBook.chapters[activeChapterIdx];
  const text = ch?.paragraphs[pIdx];
  if (!text) return;
  const item: BookHighlight = {
    id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    bookId: activeBook.id,
    bookTitle: activeBook.title,
    chapterTitle: ch.title,
    text,
    note: '',
    createdAt: Date.now(),
  };
  highlights = [item, ...highlights];
  saveBookHighlights(highlights);
  renderNotesList();
  setPlayerStatus('Đã lưu trích dẫn vào mục Trích Dẫn.');
}

async function translateSingleParagraph(pIdx: number): Promise<void> {
  const ch = activeBook.chapters[activeChapterIdx];
  const text = ch?.paragraphs[pIdx];
  if (!text) return;
  const key = `${activeBook.id}:${activeChapterIdx}:${pIdx}`;
  setPlayerStatus('Đang dịch đoạn văn sang Tiếng Việt...');

  try {
    const translated = await invoke<string>('translate_text_quick', {
      text,
      targetLang: 'vi',
    });
    if (translated && translated.trim()) {
      translatedParagraphs.set(key, translated.trim());
      renderActiveChapter();
      setPlayerStatus('Đã dịch song ngữ đoạn văn.');
      return;
    }
  } catch {
    // fallback to AI prompt below
  }

  const aiText = await askBookAi(
    `Dịch chính xác, tự nhiên sang tiếng Việt đoạn văn sau (chỉ trả về bản dịch, không thêm lời giải thích):\n\n${text}`
  );
  if (aiText) {
    translatedParagraphs.set(key, aiText.trim());
    renderActiveChapter();
    setPlayerStatus('Đã dịch song ngữ bằng AI.');
  }
}

async function askBookAi(prompt: string): Promise<string> {
  const cfg = depsRef?.getAiConfig();
  try {
    if (cfg && !cfg.local && cfg.apiKey.trim()) {
      const res = await invoke<string>('ask_gemini', {
        apiKey: cfg.apiKey.trim(),
        model: cfg.model || 'gemini-2.5-flash',
        prompt,
      });
      if (res && res.trim()) return res.trim();
    }
  } catch {
    // fallback to ollama
  }
  try {
    const res = await invoke<string>('ask_ollama', {
      model: cfg?.ollama || 'qwen2.5:7b',
      prompt,
    });
    if (res && res.trim()) return res.trim();
  } catch {
    // offline fallback
  }
  return '';
}

async function summarizeCurrentChapterWithAi(): Promise<void> {
  const ch = activeBook.chapters[activeChapterIdx];
  if (!ch) return;
  const drawer = document.getElementById('bk-ai-drawer');
  const titleEl = document.getElementById('bk-ai-drawer-title');
  const bodyEl = document.getElementById('bk-ai-drawer-body');
  if (drawer) drawer.style.display = 'block';
  if (titleEl) titleEl.textContent = `[VỊT AI] Tóm tắt & Ý cốt lõi — ${ch.title}`;
  if (bodyEl) bodyEl.textContent = 'Vịt AI đang đọc kỹ chương sách và rút trích ý chính...';

  const excerpt = ch.paragraphs.slice(0, 14).join('\n\n').slice(0, 4200);
  const prompt = [
    `Bạn là trợ lý đọc sách chuyên sâu. Hãy tóm tắt bằng Tiếng Việt (súc tích, rõ ràng, không dùng emoji) cho đoạn/chương "${ch.title}" của cuốn "${activeBook.title}" (${activeBook.author}):`,
    '1. Tóm tắt ngắn gọn trong 3-4 câu.',
    '2. 4-5 ý cốt lõi quan trọng nhất có thể áp dụng thực tế.',
    '3. 1 câu hỏi suy ngẫm để nhớ sâu.',
    '',
    'Nội dung:',
    excerpt,
  ].join('\n');

  const aiReply = await askBookAi(prompt);
  if (aiReply) {
    lastAiText = aiReply;
    if (bodyEl) bodyEl.textContent = aiReply;
    return;
  }

  const fallbackLines = [
    `[TÓM TẮT NHANH OFFLINE] ${activeBook.title} — ${ch.title}`,
    '',
    activeBook.summaryVi || 'Chưa kết nối Gemini API hoặc Ollama để phân tích AI sâu.',
    '',
    'Trích đoạn mở đầu chương:',
    ...ch.paragraphs.slice(0, 3).map((p, i) => `${i + 1}. ${p.slice(0, 220)}${p.length > 220 ? '...' : ''}`),
  ].join('\n');
  lastAiText = fallbackLines;
  if (bodyEl) bodyEl.textContent = fallbackLines;
}

async function translateActiveChapterExcerpt(): Promise<void> {
  const ch = activeBook.chapters[activeChapterIdx];
  if (!ch) return;
  const drawer = document.getElementById('bk-ai-drawer');
  const titleEl = document.getElementById('bk-ai-drawer-title');
  const bodyEl = document.getElementById('bk-ai-drawer-body');
  if (drawer) drawer.style.display = 'block';
  if (titleEl) titleEl.textContent = `[DỊCH SONG NGỮ] ${ch.title}`;
  if (bodyEl) bodyEl.textContent = 'Đang dịch nội dung chương sang Tiếng Việt...';

  const sample = ch.paragraphs.slice(0, 6).join('\n\n').slice(0, 2800);
  try {
    const res = await invoke<string>('translate_text_quick', { text: sample, targetLang: 'vi' });
    if (res && res.trim()) {
      lastAiText = res.trim();
      if (bodyEl) bodyEl.textContent = lastAiText;
      return;
    }
  } catch {
    // fallback AI
  }

  const aiRes = await askBookAi(`Dịch sang Tiếng Việt mượt mà, dễ hiểu (không emoji):\n\n${sample}`);
  lastAiText = aiRes || 'Chưa kết nối được bộ dịch trực tuyến hoặc AI. Hãy kiểm tra kết nối mạng / API Key trong Cài đặt.';
  if (bodyEl) bodyEl.textContent = lastAiText;
}

async function handleImportFiles(fileList: FileList | null): Promise<void> {
  if (!fileList || fileList.length === 0) return;
  const statusEl = document.getElementById('bk-import-status');
  let importedCount = 0;
  let lastBook: BookItem | null = null;

  for (const file of Array.from(fileList)) {
    try {
      if (statusEl) statusEl.textContent = `Đang đọc và tách chương: ${file.name}...`;
      const book = await parseImportedBookFile(file);
      await saveUserBook(book);
      userBooks = [book, ...userBooks.filter((x) => x.id !== book.id)];
      lastBook = book;
      importedCount++;
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = `[LỖI] ${file.name}: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
  }

  renderLibraryList();
  if (importedCount > 0 && lastBook) {
    if (statusEl) statusEl.textContent = `Đã nạp ${importedCount} cuốn vào Tủ Của Tôi.`;
    openBook(lastBook, true);
  }
}

function bindEvents(): void {
  const modal = getModal();
  if (!modal) return;

  depsRef?.makeDialogDraggable(
    modal,
    '#bk-modal-drag-handle',
    () => depsRef?.syncHitboxToRust(true),
    {
      minWidth: 700,
      minHeight: 490,
      onHeaderDblClick: () => toggleExpandModal(),
    }
  );

  // Theme pills
  document.querySelectorAll<HTMLButtonElement>('[data-bk-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const th = btn.dataset.bkTheme as BookReaderTheme;
      if (th === 'dark' || th === 'light' || th === 'sepia') {
        applyReaderTheme(th, true);
      }
    });
  });

  // Sync with global Settings theme toggle
  window.addEventListener('app-theme-changed', (ev: Event) => {
    const detail = (ev as CustomEvent<{ resolved?: 'dark' | 'light'; syncStudios?: boolean }>).detail;
    if (detail?.syncStudios && (detail.resolved === 'light' || detail.resolved === 'dark')) {
      applyReaderTheme(detail.resolved, true);
    }
  });

  // Left navigation rail items
  document.querySelectorAll<HTMLButtonElement>('[data-bk-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nav = (btn.dataset.bkNav as BookNavView) || 'shelf';
      switchNavView(nav);
    });
  });

  // Left navigation rail 8 topics
  document.querySelectorAll<HTMLButtonElement>('[data-bk-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = (btn.dataset.bkCat as BookCategory) || 'all';
      setActiveCategory(cat);
    });
  });

  document.getElementById('btn-bk-back-shelf')?.addEventListener('click', () => {
    switchNavView('shelf');
  });

  document.getElementById('btn-bk-font-family')?.addEventListener('click', () => {
    applyReaderFontFamily(readerFontFamily === 'serif' ? 'sans' : 'serif');
  });

  document.getElementById('btn-bk-focus')?.addEventListener('click', () => {
    toggleFocusMode();
  });

  document.getElementById('btn-bk-font-dec')?.addEventListener('click', () => applyReaderFont(readerFontPx - 1));
  document.getElementById('btn-bk-font-inc')?.addEventListener('click', () => applyReaderFont(readerFontPx + 1));

  // Reading scroll progress hairline
  const readerScroll = document.getElementById('bk-reader-scroll');
  readerScroll?.addEventListener('scroll', () => {
    const fill = document.getElementById('bk-read-progress-fill');
    if (!fill) return;
    const maxScroll = Math.max(1, readerScroll.scrollHeight - readerScroll.clientHeight);
    const pct = Math.min(100, Math.max(0, (readerScroll.scrollTop / maxScroll) * 100));
    fill.style.width = `${pct.toFixed(1)}%`;
  });

  // Header instant search input
  const curatedSearch = document.getElementById('bk-curated-search') as HTMLInputElement | null;
  curatedSearch?.addEventListener('input', () => {
    curatedSearchQuery = curatedSearch.value || '';
    if (activeNavView !== 'shelf') {
      switchNavView('shelf');
    } else {
      renderDiscoveryShelf();
    }
  });

  document.getElementById('btn-bk-minimize')?.addEventListener('click', () => {
    isMinimized = true;
    modal.classList.add('hidden');
    showMinimizedPill();
  });

  document.getElementById('btn-bk-expand')?.addEventListener('click', () => toggleExpandModal());
  document.getElementById('btn-bk-close')?.addEventListener('click', () => toggleBookStudioModal(false));

  // Online provider chips
  document.querySelectorAll<HTMLButtonElement>('[data-bk-provider]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeProvider = (btn.dataset.bkProvider as OnlineProvider) || 'gutenberg';
      document.querySelectorAll<HTMLButtonElement>('[data-bk-provider]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      void runOnlineSearch();
    });
  });

  document.getElementById('btn-bk-online-search')?.addEventListener('click', () => void runOnlineSearch());
  document.getElementById('bk-online-query')?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') void runOnlineSearch();
  });

  // Local book import
  const fileInput = document.getElementById('bk-local-file-input') as HTMLInputElement | null;
  document.getElementById('btn-bk-pick-file')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', () => {
    void handleImportFiles(fileInput.files);
    fileInput.value = '';
  });

  const dropzone = document.getElementById('bk-import-dropzone');
  dropzone?.addEventListener('dragover', (ev) => {
    ev.preventDefault();
    dropzone.classList.add('drag-over');
  });
  dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
  dropzone?.addEventListener('drop', (ev) => {
    ev.preventDefault();
    dropzone.classList.remove('drag-over');
    void handleImportFiles(ev.dataTransfer?.files || null);
  });

  // Export notes
  document.getElementById('btn-bk-export-notes')?.addEventListener('click', () => {
    if (highlights.length === 0) return;
    const text = highlights
      .map((h, i) => `${i + 1}. [${h.bookTitle} — ${h.chapterTitle}]\n"${h.text}"`)
      .join('\n\n');
    void navigator.clipboard?.writeText(text).then(() => {
      setPlayerStatus(`Đã sao chép ${highlights.length} trích dẫn vào Clipboard.`);
    });
  });

  // Chapter navigation
  const chSel = document.getElementById('bk-chapter-select') as HTMLSelectElement | null;
  chSel?.addEventListener('change', () => {
    activeChapterIdx = Number(chSel.value) || 0;
    activeParagraphIdx = 0;
    renderActiveChapter();
    persistCurrentProgress();
    if (isPlaying && playMode === 'tts') void runTtsLoop(0);
  });

  document.getElementById('btn-bk-prev-ch')?.addEventListener('click', () => {
    if (activeChapterIdx <= 0) return;
    activeChapterIdx -= 1;
    activeParagraphIdx = 0;
    renderActiveChapter();
    persistCurrentProgress();
    if (isPlaying && playMode === 'tts') void runTtsLoop(0);
  });

  document.getElementById('btn-bk-next-ch')?.addEventListener('click', () => {
    if (activeChapterIdx + 1 >= activeBook.chapters.length) return;
    activeChapterIdx += 1;
    activeParagraphIdx = 0;
    renderActiveChapter();
    persistCurrentProgress();
    if (isPlaying && playMode === 'tts') void runTtsLoop(0);
  });

  // Cancel button directly inside the live download progress bar
  document.getElementById('btn-bk-download-cancel')?.addEventListener('click', () => {
    cancelActiveDownloads();
    const btnFull = document.getElementById('btn-bk-load-full');
    if (btnFull) {
      btnFull.classList.remove('is-danger');
      btnFull.textContent = 'Tải Toàn Văn Gốc';
    }
    const btnAudio = document.getElementById('btn-bk-load-audio');
    if (btnAudio) {
      btnAudio.classList.remove('is-danger');
      btnAudio.textContent = 'Nạp Audio Thật';
    }
    setPlayerStatus('Đã dừng tải theo yêu cầu.');
  });

  // Load Full Original Text on demand — click again to cancel immediately (AbortController)
  document.getElementById('btn-bk-load-full')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-bk-load-full') as HTMLButtonElement | null;
    if (fullTextAbortCtrl) {
      cancelActiveDownloads();
      if (btn) {
        btn.classList.remove('is-danger');
        btn.textContent = 'Tải Toàn Văn Gốc';
      }
      setPlayerStatus('Đã dừng tải toàn văn.');
      return;
    }

    const ctrl = new AbortController();
    fullTextAbortCtrl = ctrl;
    const targetBook = activeBook;
    if (btn) {
      btn.classList.add('is-danger');
      btn.textContent = 'Dừng tải';
    }
    beginDownloadProgress(`Đang tải toàn văn "${targetBook.title}"...`);
    setPlayerStatus(`Đang tải toàn văn "${targetBook.title}"...`);

    try {
      let raw = '';
      // Prefer full unabridged Gutenberg book first (CORS-free via Rust), then Wikisource fallback
      if (targetBook.gutenbergId && !ctrl.signal.aborted) {
        raw = await fetchGutenbergFullText(
          targetBook.gutenbergId,
          undefined,
          ctrl.signal,
          updateDownloadProgress
        ).catch((e) => {
          if (ctrl.signal.aborted || isAbortError(e)) throw e;
          return '';
        });
      }
      if ((!raw || raw.length < 800) && targetBook.wikisourceTitle && !ctrl.signal.aborted) {
        raw = await fetchWikisourceContentByLang(
          'vi',
          targetBook.wikisourceTitle,
          ctrl.signal,
          updateDownloadProgress
        );
      }
      if ((!raw || raw.length < 800) && targetBook.enWikisourceTitle && !ctrl.signal.aborted) {
        raw = await fetchWikisourceContentByLang(
          'en',
          targetBook.enWikisourceTitle,
          ctrl.signal,
          updateDownloadProgress
        );
      }
      if (ctrl.signal.aborted || activeBook.id !== targetBook.id) return;

      if (raw && raw.length >= 300) {
        const fetchedChapters = splitRawTextIntoChapters(raw, targetBook.title);
        const prevCount = targetBook.chapters.length;
        const mergedChapters =
          targetBook.source === 'curated'
            ? [
                ...targetBook.chapters,
                ...fetchedChapters.map((c, idx) => ({
                  ...c,
                  id: `orig-${idx + 1}`,
                  title: `[Nguyên tác] ${c.title}`,
                })),
              ]
            : fetchedChapters;
        const upgraded: BookItem = {
          ...targetBook,
          chapters: mergedChapters,
          addedAt: Date.now(),
        };
        runtimeFullBookCache.set(upgraded.id, upgraded);
        void saveUserBook(upgraded).then(() => {
          userBooks = [upgraded, ...userBooks.filter((x) => x.id !== upgraded.id)];
          renderLibraryList();
        });
        fullTextAbortCtrl = null;
        endDownloadProgress();
        openBook(upgraded, true);
        // Jump straight to the first newly downloaded chapter so the user immediately sees the new chapters!
        if (upgraded.chapters.length > prevCount) {
          activeChapterIdx = prevCount;
          activeParagraphIdx = 0;
          renderActiveChapter();
          persistCurrentProgress();
        }
        setPlayerStatus(
          `Đã nạp thêm +${fetchedChapters.length} chương mới (Tổng: ${upgraded.chapters.length} chương).`
        );
      } else {
        setPlayerStatus('Không lấy được toàn văn trực tuyến cho cuốn này (máy chủ trả về nội dung trống).');
      }
    } catch (err) {
      if (ctrl.signal.aborted || isAbortError(err)) {
        setPlayerStatus('Đã dừng tải toàn văn.');
      } else {
        setPlayerStatus(`[LỖI] ${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      if (fullTextAbortCtrl === ctrl) {
        fullTextAbortCtrl = null;
        endDownloadProgress();
      }
      if (btn) {
        btn.classList.remove('is-danger');
        btn.textContent = 'Tải Toàn Văn Gốc';
      }
    }
  });

  // Load Real Human Audio on demand — click again to cancel immediately
  document.getElementById('btn-bk-load-audio')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-bk-load-audio') as HTMLButtonElement | null;
    if (audioLoadAbortCtrl) {
      cancelActiveDownloads();
      if (btn) {
        btn.classList.remove('is-danger');
        btn.textContent = 'Nạp Audio Thật';
      }
      setPlayerStatus('Đã dừng nạp Audio.');
      return;
    }

    const ctrl = new AbortController();
    audioLoadAbortCtrl = ctrl;
    const targetBook = activeBook;
    if (btn) {
      btn.classList.add('is-danger');
      btn.textContent = 'Dừng nạp';
    }
    beginDownloadProgress(`Đang nạp Sách Nói MP3 cho "${targetBook.title}"...`);
    setPlayerStatus(`Đang nạp Sách Nói MP3 cho "${targetBook.title}"...`);

    try {
      const tracks = await fetchRealAudiobookTracksForBook(
        targetBook,
        ctrl.signal,
        updateDownloadProgress
      );
      if (ctrl.signal.aborted || activeBook.id !== targetBook.id) return;
      if (tracks.length > 0) {
        const upgraded: BookItem = { ...targetBook, audioTracks: tracks };
        runtimeFullBookCache.set(upgraded.id, upgraded);
        activeBook = upgraded;
        endDownloadProgress();
        renderAudioTracksBar();
        if (btn) btn.style.display = 'none';
        void playAudioTrack(0, 0);
      } else {
        setPlayerStatus('Chưa tìm thấy bản MP3 khớp; bạn có thể nghe liền mạch bằng giọng đọc Neural TTS.');
      }
    } catch (err) {
      if (ctrl.signal.aborted || isAbortError(err)) {
        setPlayerStatus('Đã dừng nạp Audio.');
      } else {
        setPlayerStatus(`[LỖI] ${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      if (audioLoadAbortCtrl === ctrl) {
        audioLoadAbortCtrl = null;
        endDownloadProgress();
      }
      if (btn) {
        btn.classList.remove('is-danger');
        btn.textContent = 'Nạp Audio Thật';
      }
    }
  });

  // Save current book into offline user library
  document.getElementById('btn-bk-save-shelf')?.addEventListener('click', async () => {
    const copy: BookItem = { ...activeBook, addedAt: Date.now() };
    await saveUserBook(copy);
    userBooks = [copy, ...userBooks.filter((x) => x.id !== copy.id)];
    renderLibraryList();
    setPlayerStatus(`Đã lưu "${activeBook.title}" vào Tủ Của Tôi.`);
  });

  // AI Summary & Translate
  document.getElementById('btn-bk-ai-summary')?.addEventListener('click', () => void summarizeCurrentChapterWithAi());
  document.getElementById('btn-bk-translate-ch')?.addEventListener('click', () => void translateActiveChapterExcerpt());
  document.getElementById('btn-bk-ai-close')?.addEventListener('click', () => {
    const drawer = document.getElementById('bk-ai-drawer');
    if (drawer) drawer.style.display = 'none';
  });
  document.getElementById('btn-bk-ai-speak')?.addEventListener('click', () => {
    if (!lastAiText) return;
    stopAllPlayback();
    isPlaying = true;
    const tok = ++ttsSessionToken;
    updatePlayButtonUi();
    const voiceLabel = NEURAL_VOICE_LABELS[ttsVoicePref];
    setPlayerStatus(`Đang đọc tóm tắt bằng giọng ${voiceLabel} (Neural)...`);
    void speakSingleTextBlock(lastAiText, tok).then(() => {
      if (tok === ttsSessionToken) {
        isPlaying = false;
        updatePlayButtonUi();
        setPlayerStatus('Đã đọc xong phần tóm tắt.');
      }
    });
  });

  // Audio track selector
  const trackSel = document.getElementById('bk-audio-track-select') as HTMLSelectElement | null;
  trackSel?.addEventListener('change', () => {
    const idx = Number(trackSel.value) || 0;
    void playAudioTrack(idx, 0);
  });

  // Player mode toggle
  document.querySelectorAll<HTMLButtonElement>('[data-bk-play-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = (btn.dataset.bkPlayMode as BookPlayMode) || 'tts';
      if (next === playMode) return;
      stopAllPlayback();
      playMode = next;
      syncPlayModeButtons();
      if (playMode === 'audio' && !(activeBook.audioTracks && activeBook.audioTracks.length > 0)) {
        setPlayerStatus('Chưa có file Audio MP3 cho sách này. Bấm "Nạp Audio Thật" hoặc chọn sách ở LibriVox.');
      } else {
        setPlayerStatus(
          playMode === 'audio'
            ? 'Chế độ Audio MP3 sẵn sàng.'
            : `Chế độ Neural TTS (${NEURAL_VOICE_LABELS[ttsVoicePref]}) sẵn sàng.`
        );
      }
    });
  });

  // Play / Pause main button
  document.getElementById('btn-bk-player-play')?.addEventListener('click', () => {
    if (isPlaying) {
      stopAllPlayback();
      setPlayerStatus('Đã tạm dừng.');
      return;
    }
    if (playMode === 'audio') {
      const resumeSec = mp3AudioEl ? mp3AudioEl.currentTime || 0 : 0;
      void playAudioTrack(activeAudioTrackIdx, resumeSec);
    } else {
      void runTtsLoop(activeParagraphIdx);
    }
  });

  document.getElementById('btn-bk-player-prev')?.addEventListener('click', () => {
    if (playMode === 'audio' && mp3AudioEl) {
      mp3AudioEl.currentTime = Math.max(0, (mp3AudioEl.currentTime || 0) - 15);
      return;
    }
    const prev = Math.max(0, activeParagraphIdx - 1);
    activeParagraphIdx = prev;
    if (isPlaying) void runTtsLoop(prev);
    else highlightActiveParagraph(prev);
  });

  document.getElementById('btn-bk-player-next')?.addEventListener('click', () => {
    if (playMode === 'audio' && mp3AudioEl) {
      mp3AudioEl.currentTime = Math.min(mp3AudioEl.duration || 0, (mp3AudioEl.currentTime || 0) + 15);
      return;
    }
    const maxP = Math.max(0, (activeBook.chapters[activeChapterIdx]?.paragraphs.length || 1) - 1);
    const next = Math.min(maxP, activeParagraphIdx + 1);
    activeParagraphIdx = next;
    if (isPlaying) void runTtsLoop(next);
    else highlightActiveParagraph(next);
  });

  // Seek bar
  const seekEl = document.getElementById('bk-player-seek') as HTMLInputElement | null;
  seekEl?.addEventListener('change', () => {
    const pct = Number(seekEl.value) || 0;
    if (playMode === 'audio' && mp3AudioEl && mp3AudioEl.duration > 0) {
      mp3AudioEl.currentTime = (pct / 100) * mp3AudioEl.duration;
      return;
    }
    const total = activeBook.chapters[activeChapterIdx]?.paragraphs.length || 1;
    const targetIdx = Math.max(0, Math.min(total - 1, Math.floor((pct / 100) * total)));
    activeParagraphIdx = targetIdx;
    if (isPlaying) void runTtsLoop(targetIdx);
    else highlightActiveParagraph(targetIdx);
  });

  // Neural voice selector (Hoài My, Nam Minh, Andrew, Aria, Auto)
  const voiceSel = document.getElementById('bk-tts-voice-select') as HTMLSelectElement | null;
  if (voiceSel) {
    voiceSel.value = ttsVoicePref;
    voiceSel.addEventListener('change', () => {
      const val = voiceSel.value as NeuralVoicePref;
      if (val in NEURAL_VOICE_LABELS) {
        ttsVoicePref = val;
        try {
          localStorage.setItem(BOOK_TTS_VOICE_KEY, val);
        } catch {
          // ignore
        }
        renderDiscoveryShelf();
        if (isPlaying && playMode === 'tts') {
          void runTtsLoop(activeParagraphIdx);
        } else {
          setPlayerStatus(`Đã chọn giọng đọc: ${NEURAL_VOICE_LABELS[val]} (Edge Neural)`);
        }
      }
    });
  }

  const speedSel = document.getElementById('bk-speed-select') as HTMLSelectElement | null;
  speedSel?.addEventListener('change', () => {
    playbackSpeed = Math.max(0.75, Math.min(2.0, Number(speedSel.value) || 1.0));
    if (ttsAudioEl) ttsAudioEl.playbackRate = playbackSpeed;
    if (mp3AudioEl) mp3AudioEl.playbackRate = playbackSpeed;
  });

  const sleepSel = document.getElementById('bk-sleep-select') as HTMLSelectElement | null;
  sleepSel?.addEventListener('change', () => {
    const mins = Number(sleepSel.value) || 0;
    setSleepTimerMinutes(mins);
    setPlayerStatus(mins > 0 ? `Đã hẹn tự tắt sách nói sau ${mins} phút.` : 'Đã tắt hẹn giờ.');
  });
}

function toggleExpandModal(): void {
  const modal = getModal();
  if (!modal) return;
  isExpanded = !isExpanded;
  modal.classList.toggle('bk-expanded', isExpanded);
  depsRef?.syncHitboxToRust(true);
}

export function initBookStudioUi(deps: BookStudioDeps): void {
  depsRef = deps;
  if (initialized) return;
  const modal = ensureModalMounted();
  if (!modal) return;
  initialized = true;

  // Restore saved preferences
  try {
    const savedTheme = localStorage.getItem(BOOK_THEME_KEY);
    if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'sepia') {
      activeReaderTheme = savedTheme;
    } else {
      activeReaderTheme = getResolvedAppTheme();
    }
    const savedFont = Number(localStorage.getItem(BOOK_FONT_KEY));
    if (Number.isFinite(savedFont) && savedFont >= 13 && savedFont <= 24) {
      readerFontPx = savedFont;
    }
    const savedFam = localStorage.getItem(BOOK_FONT_FAMILY_KEY);
    if (savedFam === 'serif' || savedFam === 'sans') {
      readerFontFamily = savedFam;
    }
    const savedVoice = localStorage.getItem(BOOK_TTS_VOICE_KEY) as NeuralVoicePref | null;
    if (savedVoice && savedVoice in NEURAL_VOICE_LABELS) {
      ttsVoicePref = savedVoice;
    }
  } catch {
    activeReaderTheme = getResolvedAppTheme();
  }

  highlights = loadBookHighlights();
  updateRailCounts();
  applyReaderTheme(activeReaderTheme, false);
  applyReaderFont(readerFontPx);
  applyReaderFontFamily(readerFontFamily);
  bindEvents();
  openBook(CURATED_BOOKS[0], false);
  switchNavView('shelf');

  void loadSavedUserBooks().then((saved) => {
    userBooks = saved;
    // Restore any previously downloaded full-text chapters for curated books
    for (const sb of saved) {
      const base = CURATED_BOOKS.find((c) => c.id === sb.id);
      if (base && sb.chapters.length > base.chapters.length) {
        runtimeFullBookCache.set(sb.id, sb);
      }
    }
    renderLibraryList();
    renderDiscoveryShelf();
  });
}

export function isBookStudioModalOpen(): boolean {
  const modal = getModal();
  return Boolean(modal && !modal.classList.contains('hidden'));
}

export function toggleBookStudioModal(force?: boolean): void {
  if (!initialized && depsRef) {
    initBookStudioUi(depsRef);
  }
  const modal = getModal();
  if (!modal) return;

  const willOpen = typeof force === 'boolean' ? force : modal.classList.contains('hidden');
  if (willOpen) {
    isMinimized = false;
    removeMinimizedPill();
    depsRef?.closeOthers();
    modal.classList.remove('hidden');
    depsRef?.syncHitboxToRust(true);
  } else {
    cancelActiveDownloads();
    isMinimized = false;
    removeMinimizedPill();
    modal.classList.add('hidden');
    stopAllPlayback();
    depsRef?.syncHitboxToRust(true);
  }
}

export function getBookStudioHitboxRects(): Array<{ x: number; y: number; w: number; h: number }> {
  const rects: Array<{ x: number; y: number; w: number; h: number }> = [];
  const modal = getModal();
  if (modal && !modal.classList.contains('hidden')) {
    const r = modal.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      rects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    }
  }
  const pill = getMinimizedPill();
  if (pill && isMinimized) {
    const r = pill.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      rects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    }
  }
  return rects;
}
