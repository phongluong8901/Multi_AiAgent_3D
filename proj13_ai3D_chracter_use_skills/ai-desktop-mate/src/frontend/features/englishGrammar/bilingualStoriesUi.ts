import { orderedChoices } from '../englishPractice';
/**
 * Bilingual Stories & Interactive Reading Studio UI (40+ Curated Stories + AI Story Generator + Paste-Your-Own Reader).
 * - Clean English-first paragraph reading layout (matching Giao Tiếp UX):
 *   - Default mode "Tiếng Anh (Gọn)" shows clean paragraphs; expand "Chi tiết" per paragraph for Vietnamese, Key Phrases & Grammar Note.
 *   - "Song Ngữ (Anh + Việt)" displays bilingual translations inline.
 *   - "Đục Lỗ (Cloze)" masks key vocabulary words for active recall (click to reveal + hear pronunciation).
 * - Every English word is clickable for 0ms translation + IPA + TTS + Save to SRS (100,257-word offline dict).
 * - Full-story audio playback (EN or EN -> VI), speed 0.7x/1.0x, Shadowing Mic bridge, and Reading Comprehension Check.
 * Strictly zero emojis.
 */

import {
  speakEnglishInstant,
  speakEnglishTts,
  speakVietnameseTts,
  stopDuckVoiceTts,
} from '../voiceTts';
import type { DialogueWordLookupResult } from './bilingualDialogueUi';
import {
  bindSceneBannerEvents,
  buildSceneBannerHtml,
  isSceneBannerEnabled,
  renderSidebarSceneDotHtml,
  setSceneBannerEnabled,
} from './sceneMediaEngine';

export type StoryCategoryId =
  | 'life'
  | 'tech'
  | 'business'
  | 'science'
  | 'travel'
  | 'ielts'
  | 'custom';

export interface StoryParagraph {
  en: string;
  vi: string;
  keyPhrases?: string[];
  noteVi?: string;
}

export interface StoryQuestion {
  qEn: string;
  options: string[];
  answerIdx: number;
  explainVi: string;
}

export interface BilingualStoryItem {
  id: string;
  category: StoryCategoryId;
  categoryLabelVi: string;
  level: 'A2' | 'B1' | 'B2' | 'C1';
  readMinutes: number;
  titleEn: string;
  titleVi: string;
  summaryVi: string;
  paragraphs: StoryParagraph[];
  questions?: StoryQuestion[];
  isAiGenerated?: boolean;
  isCustomPasted?: boolean;
}

export interface AiStoryGenOptions {
  paragraphCount: number;
  level?: 'auto' | 'A2' | 'B1' | 'B2' | 'C1';
}

export interface BilingualStoriesHost {
  onGenerateAiStory?: (
    topic: string,
    options?: AiStoryGenOptions
  ) => Promise<BilingualStoryItem | null>;
  onContinueAiStory?: (
    story: BilingualStoryItem,
    addParagraphs: number
  ) => Promise<StoryParagraph[]>;
  onPracticeSpeakingDeep?: (sentenceEn: string, noteVi: string) => void;
  onStoryCompleted?: () => void;
  onLookupWordSync?: (word: string) => DialogueWordLookupResult | null;
  onLookupWord?: (word: string, contextSentence?: string) => Promise<DialogueWordLookupResult | null>;
  onSaveWordToSrs?: (info: DialogueWordLookupResult) => Promise<boolean>;
}

const STORY_CATEGORIES: Array<{ id: 'all' | StoryCategoryId; label: string }> = [
  { id: 'all', label: 'Tất cả chủ đề' },
  { id: 'life', label: 'Đời sống & Cảm hứng' },
  { id: 'tech', label: 'Công nghệ & AI' },
  { id: 'business', label: 'Kinh doanh & Sự nghiệp' },
  { id: 'science', label: 'Khoa học & Vũ trụ' },
  { id: 'travel', label: 'Du lịch & Văn hóa' },
  { id: 'ielts', label: 'IELTS & Học thuật' },
  { id: 'custom', label: 'AI / Tự Dán' },
];

const CUSTOM_STORIES_KEY = 'mate_eng_custom_stories_v1';
const READ_STORIES_KEY = 'mate_eng_stories_read_v1';

const FALLBACK_STARTER_STORY: BilingualStoryItem = {
  id: 'st-life-01',
  category: 'life',
  categoryLabelVi: 'Đời sống & Cảm hứng',
  level: 'A2',
  readMinutes: 2,
  titleEn: 'The Quiet Habit That Changed My Mornings',
  titleVi: 'Thói Quen Tĩnh Lặng Thay Đổi Buổi Sáng Của Tôi',
  summaryVi: 'Đang nạp kho 40 truyện song ngữ...',
  paragraphs: [
    {
      en: 'For years, my mornings began in a rush. The moment my alarm rang, I reached for my phone and scrolled through messages and news headlines before my feet even touched the floor.',
      vi: 'Suốt nhiều năm, buổi sáng của tôi bắt đầu trong vội vã. Ngay khoảnh khắc chuông báo thức reo, tôi với lấy điện thoại và lướt tin nhắn, tiêu đề tin tức ngay cả trước khi chân chạm sàn.',
      keyPhrases: ['in a rush', 'reached for', 'scrolled through'],
      noteVi: '"The moment + mệnh đề" có nghĩa là "ngay khoảnh khắc khi...".',
    },
  ],
};

type StoryDisplayMode = 'en_clean' | 'bilingual' | 'cloze';
type PlaySeqMode = 'none' | 'en' | 'bilingual';

let hostRef: BilingualStoriesHost = {};
let initialized = false;
let bankStories: BilingualStoryItem[] = [];
let bankLoadPromise: Promise<BilingualStoryItem[]> | null = null;
let customStories: BilingualStoryItem[] = [];
const readStoryIds = new Set<string>();

let activeCategory: 'all' | StoryCategoryId = 'all';
let activeLevel: 'all' | 'A2' | 'B1' | 'B2' | 'C1' = 'all';
let searchQuery = '';
let selectedStoryId = FALLBACK_STARTER_STORY.id;
let displayMode: StoryDisplayMode = 'en_clean';
let slowSpeed = false;

const expandedParaSet = new Set<string>();
const revealedClozeSet = new Set<string>();
const quizAnswers = new Map<string, number>();

// Side drawer toggles
let aiDrawerOpen = false;
let pasteDrawerOpen = false;
let isGeneratingAi = false;
let isContinuingStoryAi = false;
let storyContinueErr = '';
let aiParaCount = 4;
let aiLevelChoice: 'auto' | 'A2' | 'B1' | 'B2' | 'C1' = 'auto';
let statusMsg = '';
let statusIsError = false;
const extraParasByStory = new Map<string, StoryParagraph[]>();

const QUICK_AI_STORY_IDEAS = [
  'Kỹ sư AI làm việc từ xa',
  'Chuyến đi phượt Hà Giang',
  'Bí mật trí nhớ và giấc ngủ',
  'Thành phố xanh năm 2035',
  'Bài học từ quán cà phê nhỏ',
];

// Audio playback state
let playSeqMode: PlaySeqMode = 'none';
let playSessionToken = 0;
let activePlayingParaIdx = -1;

// Clickable word lookup state (0ms via 100K offline dict)
interface StoryWordLookupState {
  storyId: string;
  paraIdx: number;
  cleanWord: string;
  loading: boolean;
  saving: boolean;
  result: DialogueWordLookupResult | null;
  error: string;
}
let activeWordLookup: StoryWordLookupState | null = null;
let wordLookupSeq = 0;
let lastRenderedStoryId = '';

function esc(s: string): string {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cleanWordTok(raw: string): string {
  return raw.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '').trim();
}

export function preloadBilingualStoriesBank(): Promise<BilingualStoryItem[]> {
  if (bankStories.length > 0) return Promise.resolve(bankStories);
  if (bankLoadPromise) return bankLoadPromise;

  bankLoadPromise = (async () => {
    try {
      const resp = await fetch('/dict/stories_bank.json');
      if (!resp.ok) return [];
      const parsed = (await resp.json()) as BilingualStoryItem[];
      bankStories = Array.isArray(parsed) ? parsed : [];
      return bankStories;
    } catch {
      return [];
    }
  })();
  return bankLoadPromise;
}

function loadPersistedStories(): void {
  try {
    const raw = localStorage.getItem(CUSTOM_STORIES_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        customStories = arr.filter((x) => x && typeof x.id === 'string' && Array.isArray(x.paragraphs));
      }
    }
  } catch {
    customStories = [];
  }
  try {
    const rawRead = localStorage.getItem(READ_STORIES_KEY);
    if (rawRead) {
      const arr = JSON.parse(rawRead);
      if (Array.isArray(arr)) {
        arr.forEach((id) => {
          if (typeof id === 'string') readStoryIds.add(id);
        });
      }
    }
  } catch {
    // ignore
  }
}

function saveCustomStories(): void {
  try {
    localStorage.setItem(CUSTOM_STORIES_KEY, JSON.stringify(customStories.slice(0, 20)));
  } catch {
    // ignore quota
  }
}

function saveReadStoryIds(): void {
  try {
    localStorage.setItem(READ_STORIES_KEY, JSON.stringify(Array.from(readStoryIds)));
  } catch {
    // ignore quota
  }
}

function getAllStories(): BilingualStoryItem[] {
  const base = bankStories.length > 0 ? bankStories : [FALLBACK_STARTER_STORY];
  return [...customStories, ...base];
}

function getActiveStory(): BilingualStoryItem {
  const all = getAllStories();
  const base = all.find((s) => s.id === selectedStoryId) || all[0];
  const appended = extraParasByStory.get(base.id);
  if (appended && appended.length > 0) {
    return { ...base, paragraphs: [...base.paragraphs, ...appended] };
  }
  return base;
}

function getFilteredStories(): BilingualStoryItem[] {
  const q = searchQuery.trim().toLowerCase();
  return getAllStories().filter((s) => {
    if (activeCategory !== 'all') {
      if (activeCategory === 'custom') {
        if (!s.isAiGenerated && !s.isCustomPasted && s.category !== 'custom') return false;
      } else if (s.category !== activeCategory) {
        return false;
      }
    }
    if (activeLevel !== 'all' && s.level !== activeLevel) return false;
    if (!q) return true;
    const hay = `${s.titleEn} ${s.titleVi} ${s.summaryVi} ${s.categoryLabelVi}`.toLowerCase();
    return hay.includes(q);
  });
}

export function stopBilingualStoriesPlayback(): void {
  playSessionToken++;
  playSeqMode = 'none';
  activePlayingParaIdx = -1;
  stopDuckVoiceTts();
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function playSingleParagraph(para: StoryParagraph, idx: number, includeVi: boolean, forceSlow?: boolean): Promise<void> {
  stopBilingualStoriesPlayback();
  const token = ++playSessionToken;
  activePlayingParaIdx = idx;
  playSeqMode = includeVi ? 'bilingual' : 'en';
  renderStage();

  const useSlow = forceSlow !== undefined ? forceSlow : slowSpeed;
  if (!includeVi) {
    await speakEnglishInstant(para.en, useSlow, 'us');
  } else {
    await speakEnglishTts(para.en, useSlow);
    if (token !== playSessionToken) return;
    await delayMs(220);
    if (token !== playSessionToken) return;
    if (para.vi) await speakVietnameseTts(para.vi, { channel: 'english' });
  }

  if (token === playSessionToken) {
    activePlayingParaIdx = -1;
    playSeqMode = 'none';
    renderStage();
  }
}

async function startStoryPlayback(mode: 'en' | 'bilingual'): Promise<void> {
  if (playSeqMode === mode && activePlayingParaIdx >= 0) {
    stopBilingualStoriesPlayback();
    renderStage();
    return;
  }
  stopBilingualStoriesPlayback();
  const story = getActiveStory();
  const token = ++playSessionToken;
  playSeqMode = mode;

  for (let i = 0; i < story.paragraphs.length; i++) {
    if (token !== playSessionToken) return;
    const para = story.paragraphs[i];
    activePlayingParaIdx = i;
    renderStage();
    document.getElementById(`eng-story-para-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    await speakEnglishTts(para.en, slowSpeed);
    if (token !== playSessionToken) return;
    if (mode === 'bilingual' && para.vi) {
      await delayMs(240);
      if (token !== playSessionToken) return;
      await speakVietnameseTts(para.vi, { channel: 'english' });
      if (token !== playSessionToken) return;
    }
    await delayMs(380);
  }

  if (token === playSessionToken) {
    playSeqMode = 'none';
    activePlayingParaIdx = -1;
    renderStage();
  }
}

function buildClozeTargetWords(para: StoryParagraph): Set<string> {
  const targets = new Set<string>();
  if (Array.isArray(para.keyPhrases)) {
    for (const kp of para.keyPhrases) {
      const words = kp.match(/[A-Za-z]{4,}/g) || [];
      for (const w of words) {
        if (!/^(that|this|with|from|into|they|them|have|been|were|when|what|your|more|than|very)$/i.test(w)) {
          targets.add(w.toLowerCase());
        }
      }
    }
  }
  if (targets.size < 2) {
    const words = para.en.match(/[A-Za-z]{6,}/g) || [];
    for (let i = 0; i < words.length && targets.size < 4; i += 3) {
      targets.add(words[i].toLowerCase());
    }
  }
  return targets;
}

function renderInteractiveParagraphHtml(para: StoryParagraph, paraIdx: number, storyId: string): string {
  const clozeTargets = displayMode === 'cloze' ? buildClozeTargetWords(para) : null;
  const tokenRe = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
  let out = '';
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let occ = 0;

  const activeClean =
    activeWordLookup &&
    activeWordLookup.storyId === storyId &&
    activeWordLookup.paraIdx === paraIdx
      ? activeWordLookup.cleanWord.toLowerCase()
      : '';

  while ((match = tokenRe.exec(para.en)) !== null) {
    if (match.index > lastIdx) out += esc(para.en.slice(lastIdx, match.index));
    const tok = match[0];
    const clean = cleanWordTok(tok);
    const low = clean.toLowerCase();

    if (clozeTargets && clozeTargets.has(low)) {
      const cKey = `${storyId}:${paraIdx}:${occ++}`;
      const isRev = revealedClozeSet.has(cKey);
      if (!isRev) {
        const hintMask = `${clean[0]}${'_'.repeat(Math.max(3, clean.length - 1))}`;
        out += `<button type="button" class="eng-story-cloze-blank" data-story-cloze="${esc(cKey)}" data-story-cloze-word="${esc(clean)}" title="Nhấn để mở từ bị ẩn và nghe phát âm">${esc(hintMask)}</button>`;
      } else {
        out += `<button type="button" class="eng-dlg-word-btn is-cloze-revealed" data-story-word="${esc(clean)}" data-story-para="${paraIdx}" title="Nhấn để tra nghĩa 0ms">${esc(tok)}</button>`;
      }
    } else {
      const isSel = !!activeClean && low === activeClean;
      out += `<button type="button" class="eng-dlg-word-btn${isSel ? ' is-selected' : ''}" data-story-word="${esc(clean)}" data-story-para="${paraIdx}" title="Nhấn để tra nghĩa 0ms và nghe phát âm">${esc(tok)}</button>`;
    }
    lastIdx = match.index + tok.length;
  }
  if (lastIdx < para.en.length) out += esc(para.en.slice(lastIdx));
  return out;
}

function renderWordLookupCardHtml(paraIdx: number, storyId: string): string {
  if (
    !activeWordLookup ||
    activeWordLookup.storyId !== storyId ||
    activeWordLookup.paraIdx !== paraIdx
  ) {
    return '';
  }
  const st = activeWordLookup;
  const res = st.result;
  const displayWord = res?.word || st.cleanWord;

  if (st.loading) {
    return `
      <div class="eng-dlg-word-card" role="region" aria-label="Tra từ nhanh">
        <div class="eng-dlg-wl-head">
          <div class="eng-dlg-wl-title-wrap">
            <strong class="eng-dlg-wl-word">${esc(displayWord)}</strong>
            <span class="eng-dlg-wl-loading">Đang tra từ điển...</span>
          </div>
          <button type="button" class="eng-dlg-wl-close" data-story-wl-close="1" aria-label="Đóng">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </div>
    `;
  }

  if (st.error || !res) {
    return `
      <div class="eng-dlg-word-card" role="region" aria-label="Tra từ nhanh">
        <div class="eng-dlg-wl-head">
          <div class="eng-dlg-wl-title-wrap">
            <strong class="eng-dlg-wl-word">${esc(displayWord)}</strong>
            <span class="eng-dlg-wl-err">${esc(st.error || 'Chưa tra được nghĩa từ này.')}</span>
          </div>
          <button type="button" class="eng-dlg-wl-close" data-story-wl-close="1" aria-label="Đóng">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </div>
    `;
  }

  const savedLbl = st.saving ? 'Đang lưu...' : res.inSrs ? 'Đã lưu SRS' : 'Lưu SRS';
  const baseHint =
    res.baseWord && res.baseWord.toLowerCase() !== st.cleanWord.toLowerCase()
      ? `<span class="eng-dlg-wl-base">Gốc: ${esc(res.baseWord)}</span>`
      : '';

  return `
    <div class="eng-dlg-word-card" role="region" aria-label="Tra từ nhanh">
      <div class="eng-dlg-wl-head">
        <div class="eng-dlg-wl-title-wrap">
          <strong class="eng-dlg-wl-word">${esc(res.word)}</strong>
          ${res.phonetic ? `<span class="eng-dlg-wl-ipa">${esc(res.phonetic)}</span>` : ''}
          ${res.pos ? `<span class="eng-dlg-wl-pos">${esc(res.pos)}</span>` : ''}
          ${baseHint}
        </div>
        <div class="eng-dlg-wl-actions">
          <button type="button" class="eng-ghost-btn" data-story-wl-speak="normal">Nghe</button>
          <button type="button" class="eng-ghost-btn" data-story-wl-speak="slow">0.7x</button>
          <button type="button" class="eng-ghost-btn eng-dlg-wl-save ${res.inSrs ? 'is-saved' : ''}" data-story-wl-save="1" ${st.saving || res.inSrs ? 'disabled' : ''}>${savedLbl}</button>
          <button type="button" class="eng-dlg-wl-close" data-story-wl-close="1" aria-label="Đóng">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </div>
      <div class="eng-dlg-wl-meaning">${esc(res.meaningVi || 'Chưa có nghĩa tiếng Việt')}</div>
    </div>
  `;
}

async function handleWordClick(cleanWord: string, paraIdx: number): Promise<void> {
  const story = getActiveStory();
  if (!cleanWord) return;
  if (
    activeWordLookup &&
    activeWordLookup.storyId === story.id &&
    activeWordLookup.paraIdx === paraIdx &&
    activeWordLookup.cleanWord.toLowerCase() === cleanWord.toLowerCase()
  ) {
    activeWordLookup = null;
    renderStage();
    return;
  }

  void speakEnglishInstant(cleanWord, slowSpeed, 'us');

  const syncHit = hostRef.onLookupWordSync?.(cleanWord) || null;
  if (syncHit) {
    ++wordLookupSeq;
    activeWordLookup = {
      storyId: story.id,
      paraIdx,
      cleanWord,
      loading: false,
      saving: false,
      result: syncHit,
      error: '',
    };
    renderStage();
    return;
  }

  const seq = ++wordLookupSeq;
  activeWordLookup = {
    storyId: story.id,
    paraIdx,
    cleanWord,
    loading: true,
    saving: false,
    result: null,
    error: '',
  };
  renderStage();

  try {
    const res = await hostRef.onLookupWord?.(cleanWord, story.paragraphs[paraIdx]?.en || '');
    if (seq !== wordLookupSeq || !activeWordLookup) return;
    activeWordLookup = {
      ...activeWordLookup,
      loading: false,
      result: res || null,
      error: res ? '' : 'Chưa tra được nghĩa từ này.',
    };
  } catch (err) {
    if (seq !== wordLookupSeq || !activeWordLookup) return;
    activeWordLookup = {
      ...activeWordLookup,
      loading: false,
      error: String(err),
    };
  }
  renderStage();
}

function updateSearchPlaceholder(): void {
  const inp = document.getElementById('eng-story-search') as HTMLInputElement | null;
  if (inp) {
    inp.placeholder = `Tìm trong ${getAllStories().length} truyện song ngữ...`;
  }
}

function renderSidebar(): void {
  const catSel = document.getElementById('eng-story-cat-select') as HTMLSelectElement | null;
  const listEl = document.getElementById('eng-story-list');
  const aiDrawer = document.getElementById('eng-story-ai-drawer');
  const pasteDrawer = document.getElementById('eng-story-paste-drawer');
  const statusEl = document.getElementById('eng-story-status');
  const toggleAiBtn = document.getElementById('btn-story-toggle-ai');
  const togglePasteBtn = document.getElementById('btn-story-toggle-paste');

  updateSearchPlaceholder();
  const all = getAllStories();

  if (catSel) {
    catSel.innerHTML = STORY_CATEGORIES.map((c) => {
      const cnt =
        c.id === 'all'
          ? all.length
          : c.id === 'custom'
          ? all.filter((s) => s.isAiGenerated || s.isCustomPasted || s.category === 'custom').length
          : all.filter((s) => s.category === c.id).length;
      return `<option value="${c.id}" ${c.id === activeCategory ? 'selected' : ''}>${esc(c.label)} (${cnt})</option>`;
    }).join('');
  }

  if (aiDrawer) aiDrawer.style.display = aiDrawerOpen ? 'flex' : 'none';
  if (pasteDrawer) pasteDrawer.style.display = pasteDrawerOpen ? 'flex' : 'none';
  toggleAiBtn?.classList.toggle('active', aiDrawerOpen);
  togglePasteBtn?.classList.toggle('active', pasteDrawerOpen);

  if (statusEl) {
    if (statusMsg) {
      statusEl.style.display = 'block';
      statusEl.textContent = statusMsg;
      statusEl.classList.toggle('is-error', statusIsError);
    } else {
      statusEl.style.display = 'none';
      statusEl.textContent = '';
    }
  }

  if (!listEl) return;
  const filtered = getFilteredStories();
  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="eng-gr-empty">Không có bài đọc nào khớp bộ lọc.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((s) => {
      const act = s.id === selectedStoryId ? ' active' : '';
      const isRead = readStoryIds.has(s.id);
      return `
        <button type="button" class="eng-dlg-item eng-story-item${act}${isRead ? ' is-done' : ''}" data-story-select="${esc(s.id)}">
          <div class="eng-dlg-item-top">
            ${renderSidebarSceneDotHtml(s.titleEn, s.category, s.level)}
            <span class="eng-dlg-lvl lvl-${s.level.toLowerCase()}">${esc(s.level)}</span>
            <span class="eng-dlg-cat-tag">${esc(s.categoryLabelVi)}</span>
            <span class="eng-dlg-progress-tag">${isRead ? 'Đã đọc' : `${s.paragraphs.length} đoạn`}</span>
          </div>
          <div class="eng-dlg-item-en">${esc(s.titleEn)}</div>
          <div class="eng-dlg-item-vi">${esc(s.titleVi)}</div>
        </button>
      `;
    })
    .join('');

  listEl.querySelectorAll<HTMLButtonElement>('[data-story-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.storySelect || '';
      if (!id || id === selectedStoryId) return;
      stopBilingualStoriesPlayback();
      selectedStoryId = id;
      activeWordLookup = null;
      expandedParaSet.clear();
      revealedClozeSet.clear();
      renderSidebar();
      renderStage();
    });
  });
}

function renderStage(): void {
  const stage = document.getElementById('eng-story-stage');
  if (!stage) return;
  const story = getActiveStory();
  const isSameStory = lastRenderedStoryId === story.id;
  const prevBodyScroll = stage.querySelector<HTMLElement>('.eng-story-body-scroll');
  const prevBodyScrollTop = isSameStory && prevBodyScroll ? prevBodyScroll.scrollTop : 0;
  const prevStageScrollTop = isSameStory ? stage.scrollTop : 0;
  lastRenderedStoryId = story.id;
  const isRead = readStoryIds.has(story.id);
  const canDelete = Boolean(story.isAiGenerated || story.isCustomPasted);

  const parasHtml = story.paragraphs
    .map((para, idx) => {
      const expKey = `${story.id}:${idx}`;
      const isExpanded = displayMode === 'bilingual' || expandedParaSet.has(expKey);
      const isPlaying = activePlayingParaIdx === idx;
      const phrasesHtml =
        Array.isArray(para.keyPhrases) && para.keyPhrases.length > 0
          ? `<div class="eng-story-phrases-row">
              <span class="eng-story-detail-lbl">Cụm từ đắt giá:</span>
              ${para.keyPhrases
                .map(
                  (kp) =>
                    `<button type="button" class="eng-story-phrase-chip" data-story-speak-phrase="${esc(kp)}" title="Nhấn để nghe cụm từ này">${esc(kp)}</button>`
                )
                .join('')}
            </div>`
          : '';
      const noteHtml = para.noteVi
        ? `<div class="eng-story-note"><strong>Ghi chú ngữ pháp / sắc thái:</strong> ${esc(para.noteVi)}</div>`
        : '';

      return `
        <article id="eng-story-para-${idx}" class="eng-story-para-card${isPlaying ? ' is-playing' : ''}">
          <div class="eng-story-para-head">
            <span class="eng-story-para-num">Đoạn ${idx + 1}</span>
            <div class="eng-story-para-actions">
              <button type="button" class="eng-ghost-btn" data-story-para-play="${idx}" title="Nghe đoạn này">Nghe</button>
              <button type="button" class="eng-ghost-btn" data-story-para-slow="${idx}" title="Nghe chậm 0.7x">0.7x</button>
              <button type="button" class="eng-ghost-btn is-mic" data-story-para-mic="${idx}" title="Luyện đọc nhại đoạn này với Micro">Nói Thử</button>
              ${
                displayMode !== 'bilingual'
                  ? `<button type="button" class="eng-ghost-btn${isExpanded ? ' active' : ''}" data-story-para-toggle="${idx}">${isExpanded ? 'Ẩn dịch' : 'Chi tiết'}</button>`
                  : ''
              }
            </div>
          </div>
          <p class="eng-story-para-en">${renderInteractiveParagraphHtml(para, idx, story.id)}</p>
          ${renderWordLookupCardHtml(idx, story.id)}
          ${
            isExpanded
              ? `<div class="eng-story-para-details">
                  ${para.vi ? `<div class="eng-story-para-vi">${esc(para.vi)}</div>` : '<div class="eng-story-para-vi">Bài tự dán: bấm vào từng từ tiếng Anh ở trên để dịch tức thì 0ms.</div>'}
                  ${phrasesHtml}
                  ${noteHtml}
                </div>`
              : ''
          }
        </article>
      `;
    })
    .join('');

  const quizHtml =
    Array.isArray(story.questions) && story.questions.length > 0
      ? `
        <div class="eng-story-quiz-card">
          <div class="eng-story-quiz-title">KIỂM TRA ĐỌC HIỂU NHANH (${story.questions.length} CÂU)</div>
          <div class="eng-story-quiz-list">
            ${story.questions
              .map((q, qIdx) => {
                const qKey = `${story.id}:q:${qIdx}`;
                const picked = quizAnswers.get(qKey);
                const optsHtml = orderedChoices(q.options, qKey).map(({opt,oIdx}, position) => {
                    let cls = 'eng-gr-opt-btn';
                    if (picked !== undefined) {
                      if (oIdx === q.answerIdx) cls += ' is-correct';
                      else if (oIdx === picked) cls += ' is-wrong';
                    }
                    return `<button type="button" class="${cls}" data-story-q="${qIdx}" data-story-opt="${oIdx}">${String.fromCharCode(65 + position)}. ${esc(opt)}</button>`;
                  })
                  .join('');
                const fb =
                  picked !== undefined
                    ? `<div class="eng-gr-drill-fb ${picked === q.answerIdx ? 'ok' : 'err'}"><strong>${picked === q.answerIdx ? '[CHÍNH XÁC]' : '[CHƯA ĐÚNG]'}</strong> ${esc(q.explainVi)}</div>`
                    : '';
                return `
                  <div class="eng-story-q-item">
                    <div class="eng-story-q-prompt"><strong>Câu ${qIdx + 1}:</strong> ${esc(q.qEn)}</div>
                    <div class="eng-gr-drill-opts">${optsHtml}</div>
                    ${fb}
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  stage.innerHTML = `
    <div class="eng-story-stage-head">
      <div class="eng-story-head-top">
        <div class="eng-story-head-badges">
          <span class="eng-dlg-lvl lvl-${story.level.toLowerCase()}">${esc(story.level)}</span>
          <span class="eng-dlg-cat-tag">${esc(story.categoryLabelVi)}</span>
          <span class="eng-story-read-time">~${story.readMinutes} phút đọc &middot; ${story.paragraphs.length} đoạn</span>
        </div>
        <div class="eng-story-head-btns">
          ${canDelete ? `<button type="button" id="btn-story-delete" class="eng-ghost-pill eng-story-del-btn">Xóa Bài</button>` : ''}
          <button type="button" id="btn-story-mark-read" class="eng-ghost-pill${isRead ? ' active' : ''}">${isRead ? 'Đã Đọc Xong' : 'Đánh Dấu Đã Đọc'}</button>
        </div>
      </div>
      <h3 class="eng-story-title-en">${esc(story.titleEn)}</h3>
      <div class="eng-story-title-vi">${esc(story.titleVi)}</div>
      <div class="eng-story-summary">${esc(story.summaryVi)}</div>

      <div class="eng-story-controls-bar">
        <div class="eng-seg-track">
          <button type="button" class="eng-seg-btn${displayMode === 'en_clean' ? ' active' : ''}" data-story-mode="en_clean">Tiếng Anh (Gọn)</button>
          <button type="button" class="eng-seg-btn${displayMode === 'bilingual' ? ' active' : ''}" data-story-mode="bilingual">Song Ngữ (Anh + Việt)</button>
          <button type="button" class="eng-seg-btn${displayMode === 'cloze' ? ' active' : ''}" data-story-mode="cloze">Đục Lỗ (Cloze)</button>
        </div>
        <div class="eng-story-audio-bar">
          <button type="button" id="btn-story-toggle-banner" class="eng-ghost-pill${isSceneBannerEnabled() ? ' active' : ''}" title="Bật/Tắt ảnh bìa minh họa cho truyện">${isSceneBannerEnabled() ? 'Ảnh: Bật' : 'Ảnh: Tắt'}</button>
          <button type="button" id="btn-story-speed" class="eng-ghost-pill${slowSpeed ? ' active' : ''}">${slowSpeed ? '0.7x' : '1.0x'}</button>
          <button type="button" id="btn-story-play-en" class="eng-primary-pill">${playSeqMode === 'en' ? 'Dừng Phát' : 'Phát Cả Bài'}</button>
          <button type="button" id="btn-story-play-bi" class="eng-ghost-pill${playSeqMode === 'bilingual' ? ' active' : ''}">${playSeqMode === 'bilingual' ? 'Dừng EN->VI' : 'Nghe EN->VI'}</button>
        </div>
      </div>
    </div>

    <div class="eng-story-body-scroll">
      ${buildSceneBannerHtml({
        prefix: 'story',
        itemKey: `story:${story.id}`,
        titleEn: story.titleEn,
        titleVi: story.titleVi,
        category: story.category,
        level: story.level,
        extraText: story.summaryVi,
      })}
      <div class="eng-story-tip-bar">Mẹo đọc sâu: Bấm vào bất kỳ từ Tiếng Anh nào trong bài để dịch nhanh 0ms (kho 100K từ), nghe phát âm &amp; lưu vào Sổ Từ SRS.</div>
      <div class="eng-story-paras-stack">${parasHtml}</div>
      ${
        hostRef.onContinueAiStory
          ? `<div class="eng-ai-continue-bar">
              <button id="btn-story-ai-continue" class="eng-ghost-pill eng-ai-continue-btn" type="button" ${isContinuingStoryAi ? 'disabled' : ''}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 4.7L19 9.5l-4.2 3.1L16 18l-4-2.8L8 18l1.2-5.4L5 9.5l5.1-1.8L12 3z"></path></svg>
                <span>${isContinuingStoryAi ? 'AI đang viết tiếp 2 đoạn...' : '+ AI Viết Tiếp (+2 đoạn song ngữ)'}</span>
              </button>
              ${storyContinueErr ? `<span class="eng-ai-continue-err">${esc(storyContinueErr)}</span>` : ''}
            </div>`
          : ''
      }
      ${quizHtml}
    </div>
  `;

  // Preserve reading scroll position on in-place interactions (word lookup, cloze reveal, SRS save, quiz)
  const nextBodyScroll = stage.querySelector<HTMLElement>('.eng-story-body-scroll');
  if (isSameStory) {
    if (nextBodyScroll) nextBodyScroll.scrollTop = prevBodyScrollTop;
    stage.scrollTop = prevStageScrollTop;
    // If a word lookup card just opened near the bottom edge, nudge down slightly so it stays fully visible
    if (activeWordLookup && nextBodyScroll) {
      const cardEl = nextBodyScroll.querySelector<HTMLElement>('.eng-dlg-word-card');
      if (cardEl) {
        const scRect = nextBodyScroll.getBoundingClientRect();
        const cardRect = cardEl.getBoundingClientRect();
        if (cardRect.bottom > scRect.bottom - 8) {
          nextBodyScroll.scrollTop += cardRect.bottom - scRect.bottom + 14;
        }
      }
    }
  } else {
    if (nextBodyScroll) nextBodyScroll.scrollTop = 0;
    stage.scrollTop = 0;
  }

  // Bind display mode
  stage.querySelectorAll<HTMLButtonElement>('[data-story-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      displayMode = (btn.dataset.storyMode as StoryDisplayMode) || 'en_clean';
      renderStage();
    });
  });

  // Audio controls
  stage.querySelector('#btn-story-toggle-banner')?.addEventListener('click', () => {
    setSceneBannerEnabled(!isSceneBannerEnabled());
    renderStage();
  });

  bindSceneBannerEvents(
    stage,
    {
      prefix: 'story',
      itemKey: `story:${story.id}`,
      titleEn: story.titleEn,
      titleVi: story.titleVi,
      category: story.category,
      level: story.level,
      extraText: story.summaryVi,
    },
    () => renderStage()
  );

  stage.querySelector('#btn-story-speed')?.addEventListener('click', () => {
    slowSpeed = !slowSpeed;
    renderStage();
  });
  stage.querySelector('#btn-story-play-en')?.addEventListener('click', () => {
    void startStoryPlayback('en');
  });
  stage.querySelector('#btn-story-play-bi')?.addEventListener('click', () => {
    void startStoryPlayback('bilingual');
  });

  // Mark read / delete
  stage.querySelector('#btn-story-mark-read')?.addEventListener('click', () => {
    if (readStoryIds.has(story.id)) {
      readStoryIds.delete(story.id);
    } else {
      readStoryIds.add(story.id);
      hostRef.onStoryCompleted?.();
    }
    saveReadStoryIds();
    renderSidebar();
    renderStage();
  });

  stage.querySelector('#btn-story-delete')?.addEventListener('click', () => {
    stopBilingualStoriesPlayback();
    customStories = customStories.filter((s) => s.id !== story.id);
    saveCustomStories();
    selectedStoryId = getAllStories()[0].id;
    renderSidebar();
    renderStage();
  });

  // Per-paragraph controls
  stage.querySelectorAll<HTMLButtonElement>('[data-story-para-play]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.storyParaPlay);
      if (story.paragraphs[idx]) void playSingleParagraph(story.paragraphs[idx], idx, false);
    });
  });
  stage.querySelectorAll<HTMLButtonElement>('[data-story-para-slow]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.storyParaSlow);
      if (story.paragraphs[idx]) void playSingleParagraph(story.paragraphs[idx], idx, false, true);
    });
  });
  stage.querySelectorAll<HTMLButtonElement>('[data-story-para-mic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.storyParaMic);
      const para = story.paragraphs[idx];
      if (para && hostRef.onPracticeSpeakingDeep) {
        hostRef.onPracticeSpeakingDeep(para.en, `${story.titleVi} — Đoạn ${idx + 1}`);
      }
    });
  });
  stage.querySelectorAll<HTMLButtonElement>('[data-story-para-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.storyParaToggle);
      const key = `${story.id}:${idx}`;
      if (expandedParaSet.has(key)) expandedParaSet.delete(key);
      else expandedParaSet.add(key);
      renderStage();
    });
  });

  // Key phrases speech
  stage.querySelectorAll<HTMLButtonElement>('[data-story-speak-phrase]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.storySpeakPhrase || '';
      if (p) void speakEnglishInstant(p, slowSpeed, 'us');
    });
  });

  // Cloze blank reveal
  stage.querySelectorAll<HTMLButtonElement>('[data-story-cloze]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.storyCloze || '';
      const w = btn.dataset.storyClozeWord || '';
      if (k) revealedClozeSet.add(k);
      if (w) void speakEnglishInstant(w, slowSpeed, 'us');
      renderStage();
    });
  });

  // Clickable word lookup
  stage.querySelectorAll<HTMLButtonElement>('[data-story-word]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const w = btn.dataset.storyWord || '';
      const pIdx = Number(btn.dataset.storyPara);
      if (w && !Number.isNaN(pIdx)) void handleWordClick(w, pIdx);
    });
  });

  // Word lookup card buttons
  stage.querySelector('[data-story-wl-close]')?.addEventListener('click', () => {
    activeWordLookup = null;
    renderStage();
  });
  stage.querySelectorAll<HTMLButtonElement>('[data-story-wl-speak]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!activeWordLookup?.result) return;
      void speakEnglishInstant(activeWordLookup.result.word, btn.dataset.storyWlSpeak === 'slow', 'us');
    });
  });
  stage.querySelector('[data-story-wl-save]')?.addEventListener('click', async () => {
    if (!activeWordLookup?.result || activeWordLookup.saving || !hostRef.onSaveWordToSrs) return;
    activeWordLookup.saving = true;
    renderStage();
    const ok = await hostRef.onSaveWordToSrs(activeWordLookup.result).catch(() => false);
    if (activeWordLookup && activeWordLookup.result) {
      activeWordLookup.saving = false;
      if (ok) activeWordLookup.result.inSrs = true;
      renderStage();
    }
  });

  // Quiz options
  stage.querySelectorAll<HTMLButtonElement>('[data-story-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qIdx = Number(btn.dataset.storyQ);
      const oIdx = Number(btn.dataset.storyOpt);
      if (!Number.isNaN(qIdx) && !Number.isNaN(oIdx)) {
        quizAnswers.set(`${story.id}:q:${qIdx}`, oIdx);
        renderStage();
      }
    });
  });

  stage.querySelector<HTMLButtonElement>('#btn-story-ai-continue')?.addEventListener('click', () => {
    void handleContinueAiStory();
  });
}

async function handleContinueAiStory(): Promise<void> {
  if (isContinuingStoryAi || !hostRef.onContinueAiStory) return;
  const story = getActiveStory();
  isContinuingStoryAi = true;
  storyContinueErr = '';
  renderStage();
  try {
    const added = await hostRef.onContinueAiStory(story, 2);
    if (!added || added.length === 0) {
      storyContinueErr = 'AI chưa viết tiếp được — hãy kiểm tra cấu hình AI hoặc thử lại.';
    } else if (story.isAiGenerated || story.isCustomPasted) {
      const idx = customStories.findIndex((s) => s.id === story.id);
      if (idx !== -1) {
        customStories[idx] = {
          ...customStories[idx],
          paragraphs: [...customStories[idx].paragraphs, ...added],
        };
        saveCustomStories();
      }
    } else {
      const prev = extraParasByStory.get(story.id) || [];
      extraParasByStory.set(story.id, [...prev, ...added]);
    }
  } catch (err) {
    storyContinueErr = `Lỗi mở rộng AI: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    isContinuingStoryAi = false;
    renderSidebar();
    renderStage();
  }
}

async function handleCreateAiStory(): Promise<void> {
  if (isGeneratingAi) return;
  const topicInp = document.getElementById('eng-story-ai-topic') as HTMLInputElement | null;
  const topic = (topicInp?.value || '').trim();
  if (!topic) {
    statusMsg = '[WARN] Hãy nhập chủ đề truyện muốn AI viết (vd: Khởi nghiệp AI, Chuyến đi Đà Lạt...).';
    statusIsError = true;
    renderSidebar();
    topicInp?.focus();
    return;
  }
  if (!hostRef.onGenerateAiStory) {
    statusMsg = '[WARN] Chưa kết nối AI Story Writer.';
    statusIsError = true;
    renderSidebar();
    return;
  }

  isGeneratingAi = true;
  statusMsg = `[AI] Đang soạn truyện song ngữ ${aiParaCount} đoạn về "${topic}"...`;
  statusIsError = false;
  renderSidebar();
  const btn = document.getElementById('btn-story-ai-create') as HTMLButtonElement | null;
  if (btn) btn.disabled = true;

  try {
    const created = await hostRef.onGenerateAiStory(topic, {
      paragraphCount: aiParaCount,
      level: aiLevelChoice,
    });
    if (!created) {
      statusMsg = '[ERROR] AI chưa trả về định dạng truyện hợp lệ. Hãy kiểm tra API Key hoặc thử lại.';
      statusIsError = true;
    } else {
      customStories.unshift(created);
      saveCustomStories();
      selectedStoryId = created.id;
      activeCategory = 'all';
      activeLevel = 'all';
      expandedParaSet.clear();
      revealedClozeSet.clear();
      aiDrawerOpen = false;
      statusMsg = `[THÀNH CÔNG] Đã tạo truyện "${created.titleEn}" (${created.paragraphs.length} đoạn)!`;
      statusIsError = false;
      if (topicInp) topicInp.value = '';
    }
  } catch (err) {
    statusMsg = `[ERROR] Không tạo được truyện AI: ${String(err)}`;
    statusIsError = true;
  } finally {
    isGeneratingAi = false;
    if (btn) btn.disabled = false;
    renderSidebar();
    renderStage();
  }
}

function handlePasteCustomStory(): void {
  const titleInp = document.getElementById('eng-story-paste-title') as HTMLInputElement | null;
  const textArea = document.getElementById('eng-story-paste-body') as HTMLTextAreaElement | null;
  const rawBody = (textArea?.value || '').trim();
  if (rawBody.length < 20) {
    statusMsg = '[WARN] Hãy dán ít nhất một đoạn văn tiếng Anh (từ 20 ký tự trở lên).';
    statusIsError = true;
    renderSidebar();
    textArea?.focus();
    return;
  }

  const rawParas = rawBody
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 10);

  const paras: StoryParagraph[] = (rawParas.length > 0 ? rawParas : [rawBody]).map((en) => ({
    en,
    vi: '',
    keyPhrases: [],
    noteVi: 'Bài đọc tự dán — nhấn trực tiếp vào từng từ để tra nghĩa 0ms và lưu SRS.',
  }));

  const title = (titleInp?.value || '').trim() || `Custom Article (${paras.length} paragraphs)`;
  const customItem: BilingualStoryItem = {
    id: `paste-story-${Date.now()}`,
    category: 'custom',
    categoryLabelVi: 'Bài Tự Dán',
    level: 'B2',
    readMinutes: Math.max(1, Math.round(rawBody.split(/\s+/).length / 130)),
    titleEn: title,
    titleVi: 'Bài đọc tiếng Anh do bạn tự nhập',
    summaryVi: 'Tự động tách đoạn — bấm từng từ để dịch nhanh 0ms, nghe TTS hoặc luyện Đục Lỗ (Cloze).',
    paragraphs: paras,
    isCustomPasted: true,
  };

  customStories.unshift(customItem);
  saveCustomStories();
  selectedStoryId = customItem.id;
  activeCategory = 'all';
  activeLevel = 'all';
  pasteDrawerOpen = false;
  statusMsg = `[THÀNH CÔNG] Đã nạp bài "${title}" (${paras.length} đoạn) vào phòng đọc!`;
  statusIsError = false;
  if (titleInp) titleInp.value = '';
  if (textArea) textArea.value = '';
  renderSidebar();
  renderStage();
}

export function initBilingualStoriesTab(host: BilingualStoriesHost): void {
  hostRef = host;
  if (initialized) return;
  const pane = document.getElementById('eng-pane-stories');
  if (!pane) return;
  initialized = true;

  loadPersistedStories();

  pane.innerHTML = `
    <div class="eng-dlg-layout eng-story-layout">
      <aside class="eng-dlg-sidebar eng-story-sidebar">
        <div class="eng-dlg-side-toolbar">
          <input id="eng-story-search" class="dash-input eng-dlg-search-inp" type="text" placeholder="Tìm trong 100 truyện song ngữ..." autocomplete="off" />
          <div class="eng-story-filter-row">
            <select id="eng-story-cat-select" class="dash-select eng-dlg-cat-select" aria-label="Chủ đề truyện"></select>
            <select id="eng-story-lvl-select" class="dash-select eng-story-lvl-select" aria-label="Cấp độ CEFR">
              <option value="all">Mọi cấp</option>
              <option value="A2">A2</option>
              <option value="B1">B1</option>
              <option value="B2">B2</option>
              <option value="C1">C1</option>
            </select>
          </div>
          <div class="eng-story-side-btns">
            <button id="btn-story-toggle-ai" class="eng-ghost-pill" type="button" title="Nhờ AI viết một truyện song ngữ mới theo chủ đề bất kỳ">+ AI Tạo Truyện</button>
            <button id="btn-story-toggle-paste" class="eng-ghost-pill" type="button" title="Dán bất kỳ bài báo/đoạn văn tiếng Anh nào để đọc & tra từ 0ms">+ Dán Bài Riêng</button>
          </div>

          <div id="eng-story-ai-drawer" class="eng-dlg-ai-drawer" style="display: none;">
            <input id="eng-story-ai-topic" class="dash-input eng-dlg-ai-topic-inp" type="text" placeholder="Chủ đề truyện (vd: Khởi nghiệp AI, Phượt Hà Giang)..." autocomplete="off" />
            <div class="eng-dlg-ai-config-row">
              <select id="eng-story-ai-paras" class="dash-select eng-dlg-ai-select" title="Số đoạn văn">
                <option value="3">3 đoạn</option>
                <option value="4" selected>4 đoạn</option>
                <option value="6">6 đoạn</option>
              </select>
              <select id="eng-story-ai-level" class="dash-select eng-dlg-ai-select" title="Trình độ CEFR">
                <option value="auto" selected>Cấp: Tự động</option>
                <option value="A2">Cấp A2</option>
                <option value="B1">Cấp B1</option>
                <option value="B2">Cấp B2</option>
                <option value="C1">Cấp C1</option>
              </select>
              <button id="btn-story-ai-create" class="eng-primary-pill" type="button" style="flex-shrink: 0;">Tạo</button>
            </div>
            <div class="eng-ai-quick-chips">
              ${QUICK_AI_STORY_IDEAS.map(
                (idea) =>
                  `<button type="button" class="eng-ai-quick-chip" data-story-ai-chip="${esc(idea)}" title="Bấm để điền nhanh & tạo truyện ngay bằng AI">${esc(idea)}</button>`
              ).join('')}
            </div>
          </div>

          <div id="eng-story-paste-drawer" class="eng-dlg-ai-drawer" style="display: none;">
            <input id="eng-story-paste-title" class="dash-input" type="text" placeholder="Tiêu đề bài đọc (tùy chọn)..." autocomplete="off" />
            <textarea id="eng-story-paste-body" class="eng-story-paste-ta" rows="4" placeholder="Dán đoạn văn hoặc bài báo tiếng Anh vào đây (cách đoạn bằng dòng trống)..."></textarea>
            <button id="btn-story-paste-save" class="eng-primary-pill" type="button" style="align-self: flex-end;">Nạp Vào Phòng Đọc</button>
          </div>

          <div id="eng-story-status" class="eng-dlg-ai-status" style="display: none;"></div>
        </div>

        <div id="eng-story-list" class="eng-dlg-list"></div>
      </aside>

      <section id="eng-story-stage" class="eng-dlg-stage eng-story-stage"></section>
    </div>
  `;

  const searchInp = document.getElementById('eng-story-search') as HTMLInputElement | null;
  searchInp?.addEventListener('input', () => {
    searchQuery = searchInp.value;
    renderSidebar();
  });

  const catSel = document.getElementById('eng-story-cat-select') as HTMLSelectElement | null;
  catSel?.addEventListener('change', () => {
    activeCategory = (catSel.value as 'all' | StoryCategoryId) || 'all';
    renderSidebar();
  });

  const lvlSel = document.getElementById('eng-story-lvl-select') as HTMLSelectElement | null;
  lvlSel?.addEventListener('change', () => {
    activeLevel = (lvlSel.value as 'all' | 'A2' | 'B1' | 'B2' | 'C1') || 'all';
    renderSidebar();
  });

  document.getElementById('btn-story-toggle-ai')?.addEventListener('click', () => {
    aiDrawerOpen = !aiDrawerOpen;
    if (aiDrawerOpen) pasteDrawerOpen = false;
    renderSidebar();
    if (aiDrawerOpen) window.setTimeout(() => document.getElementById('eng-story-ai-topic')?.focus(), 20);
  });

  document.getElementById('btn-story-toggle-paste')?.addEventListener('click', () => {
    pasteDrawerOpen = !pasteDrawerOpen;
    if (pasteDrawerOpen) aiDrawerOpen = false;
    renderSidebar();
    if (pasteDrawerOpen) window.setTimeout(() => document.getElementById('eng-story-paste-body')?.focus(), 20);
  });

  document.getElementById('eng-story-ai-paras')?.addEventListener('change', (ev) => {
    const v = Number((ev.target as HTMLSelectElement).value);
    if (Number.isFinite(v) && v >= 2 && v <= 8) aiParaCount = v;
  });

  document.getElementById('eng-story-ai-level')?.addEventListener('change', (ev) => {
    aiLevelChoice = ((ev.target as HTMLSelectElement).value as 'auto' | 'A2' | 'B1' | 'B2' | 'C1') || 'auto';
  });

  document.getElementById('btn-story-ai-create')?.addEventListener('click', () => {
    void handleCreateAiStory();
  });
  document.getElementById('eng-story-ai-topic')?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      void handleCreateAiStory();
    }
  });

  pane.querySelectorAll<HTMLButtonElement>('[data-story-ai-chip]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const idea = chip.dataset.storyAiChip || '';
      const inp = document.getElementById('eng-story-ai-topic') as HTMLInputElement | null;
      if (inp && idea) {
        inp.value = idea;
        void handleCreateAiStory();
      }
    });
  });

  document.getElementById('btn-story-paste-save')?.addEventListener('click', () => {
    handlePasteCustomStory();
  });

  renderSidebar();
  renderStage();

  void preloadBilingualStoriesBank().then((loaded) => {
    if (loaded.length > 0) {
      if (selectedStoryId === FALLBACK_STARTER_STORY.id) {
        selectedStoryId = loaded[0].id;
      }
      renderSidebar();
      renderStage();
    }
  });
}

export function refreshBilingualStoriesTab(): void {
  if (!initialized) {
    initBilingualStoriesTab(hostRef);
    return;
  }
  renderSidebar();
  renderStage();
}
