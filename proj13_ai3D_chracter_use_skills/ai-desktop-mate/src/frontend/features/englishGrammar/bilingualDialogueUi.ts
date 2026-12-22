/**
 * Bilingual Listening & Speaking Conversation Studio UI.
 * Clean English-first conversation view:
 * - Shows ONLY clean natural English sentences by default for distraction-free reading & listening.
 * - Each turn has an instant "Chi tiết" expand toggle (or click the sentence) revealing IPA,
 *   Vietnamese translation, Key Phrase audio chip, Pronunciation/Culture Tip, and EN->VI playback.
 * - 30 curated real-world scenarios (180 turns) across 5 categories + live search + AI Scenario Generator.
 * - Roleplay Mode (Partner reads A, Learner speaks B with inline Mic word-by-word scoring).
 * Strictly zero emojis.
 */

import {
  speakEnglishInstant,
  speakEnglishTts,
  speakVietnameseTts,
  stopDuckVoiceTts,
} from '../voiceTts';
import {
  BILINGUAL_DIALOGUE_SCENARIOS,
  DIALOGUE_CATEGORIES,
  type BilingualDialogueScenario,
  type BilingualDialogueTurn,
  type DialogueCategoryId,
} from './bilingualDialogueData';
import { getExtraDialoguesSync, preloadExtraDialogues } from './offlineBanksLoader';
import {
  bindSceneBannerEvents,
  buildSceneBannerHtml,
  isSceneBannerEnabled,
  renderSidebarSceneDotHtml,
  setSceneBannerEnabled,
} from './sceneMediaEngine';

type DisplayMode = 'en_clean' | 'all_details' | 'vi_reflex';
type PracticeMode = 'listen' | 'roleplay_b';
type PlaySequenceMode = 'none' | 'en' | 'bilingual';

export interface AiDialogueGenOptions {
  turnCount: number;
  level?: 'auto' | 'A2' | 'B1' | 'B2' | 'C1';
}

export interface DialogueWordLookupResult {
  word: string;
  baseWord?: string;
  phonetic: string;
  pos: string;
  meaningVi: string;
  definitionEn?: string;
  exampleEn?: string;
  exampleVi?: string;
  source?: 'offline' | 'cache' | 'vocab' | 'translate' | 'ai';
  inSrs?: boolean;
}

export interface BilingualDialogueHost {
  onGenerateAiDialogue?: (
    topic: string,
    options?: AiDialogueGenOptions
  ) => Promise<BilingualDialogueScenario | null>;
  onContinueAiDialogue?: (
    scenario: BilingualDialogueScenario,
    addTurns: number
  ) => Promise<BilingualDialogueTurn[]>;
  onPracticeSpeakingDeep?: (sentenceEn: string, noteVi: string) => void;
  onTurnMastered?: () => void;
  onLookupWordSync?: (word: string) => DialogueWordLookupResult | null;
  onLookupWord?: (
    word: string,
    contextSentence?: string
  ) => Promise<DialogueWordLookupResult | null>;
  onPrefetchScenarioWords?: (sentencesEn: string[]) => void;
  onSaveWordToSrs?: (info: DialogueWordLookupResult) => Promise<boolean>;
}

interface TurnMicResult {
  transcript: string;
  pct: number;
  tokens: Array<{ word: string; status: 'hit' | 'close' | 'miss' }>;
}

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal?: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const CUSTOM_SCENARIOS_STORAGE_KEY = 'mate_eng_custom_dialogues_v1';
const MASTERED_TURNS_STORAGE_KEY = 'mate_eng_dialogue_mastered_v1';

let hostRef: BilingualDialogueHost = {};
let initialized = false;
let activeCategory: 'all' | DialogueCategoryId = 'all';
let sidebarSearchQuery = '';
let selectedScenarioId = BILINGUAL_DIALOGUE_SCENARIOS[0].id;
let displayMode: DisplayMode = 'en_clean';
let practiceMode: PracticeMode = 'listen';
let slowSpeed = false;

let customScenarios: BilingualDialogueScenario[] = [];
const masteredTurnKeys = new Set<string>();
const expandedTurnIndices = new Set<number>();
const turnMicResults = new Map<string, TurnMicResult>();

// Playback state
let playSeqMode: PlaySequenceMode = 'none';
let playSessionToken = 0;
let activePlayingTurnIdx = -1;
let isGeneratingAi = false;
let isContinuingAi = false;
let aiContinueError = '';
let aiCreatorExpanded = false;
let aiStatusMessage = '';
let aiTurnCount = 6;
let aiLevelChoice: 'auto' | 'A2' | 'B1' | 'B2' | 'C1' = 'auto';
const extraTurnsByScenario = new Map<string, BilingualDialogueTurn[]>();

const QUICK_AI_DIALOGUE_IDEAS = [
  'Đàm phán lương Remote',
  'Xử lý sự cố Server gấp',
  'Thuê căn hộ nước ngoài',
  'IELTS: AI thay đổi giáo dục',
  'Gọi món & hỏi dị ứng đồ ăn',
];

// Quick Word Lookup state (click any English word in dialogue to translate & save)
interface ActiveWordLookupState {
  scenarioId: string;
  turnIdx: number;
  rawWord: string;
  cleanWord: string;
  loading: boolean;
  saving: boolean;
  result: DialogueWordLookupResult | null;
  error: string;
}
let activeWordLookup: ActiveWordLookupState | null = null;
let lastRenderedScenarioId = '';
let wordLookupSeq = 0;
const prefetchedScenarioIds = new Set<string>();

function triggerScenarioWordPrefetch(scenario: BilingualDialogueScenario) {
  if (!hostRef.onPrefetchScenarioWords || prefetchedScenarioIds.has(scenario.id)) return;
  prefetchedScenarioIds.add(scenario.id);
  const sentences = scenario.turns.map((t) => t.en).filter(Boolean);
  if (sentences.length > 0) {
    hostRef.onPrefetchScenarioWords(sentences);
  }
}

// Inline Mic Recognition state
let inlineRec: SpeechRecLike | null = null;
let activeMicTurnIdx = -1;
let inlineMicStatus = '';

function escHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cleanClickedWordToken(raw: string): string {
  return raw.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '').trim();
}

function renderClickableEnglishSentence(
  sentence: string,
  turnIdx: number,
  scenarioId: string
): string {
  const tokenRe = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
  let out = '';
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  const activeClean =
    activeWordLookup &&
    activeWordLookup.scenarioId === scenarioId &&
    activeWordLookup.turnIdx === turnIdx
      ? activeWordLookup.cleanWord.toLowerCase()
      : '';

  while ((match = tokenRe.exec(sentence)) !== null) {
    if (match.index > lastIdx) {
      out += escHtml(sentence.slice(lastIdx, match.index));
    }
    const wordText = match[0];
    const clean = cleanClickedWordToken(wordText);
    const isSelected = !!activeClean && clean.toLowerCase() === activeClean;
    out += `<button type="button" class="eng-dlg-word-btn ${isSelected ? 'is-selected' : ''}" data-dlg-word="${escHtml(wordText)}" data-dlg-word-turn="${turnIdx}" title="Nhấn để tra nghĩa và nghe phát âm từ này">${escHtml(wordText)}</button>`;
    lastIdx = match.index + wordText.length;
  }
  if (lastIdx < sentence.length) {
    out += escHtml(sentence.slice(lastIdx));
  }
  return out;
}

function renderWordLookupCardHtml(turnIdx: number, scenarioId: string): string {
  if (
    !activeWordLookup ||
    activeWordLookup.scenarioId !== scenarioId ||
    activeWordLookup.turnIdx !== turnIdx
  ) {
    return '';
  }

  const state = activeWordLookup;
  const res = state.result;
  const displayWord = res?.word || state.cleanWord || state.rawWord;
  const baseHint =
    res?.baseWord && res.baseWord.toLowerCase() !== state.cleanWord.toLowerCase()
      ? `<span class="eng-dlg-wl-base">Gốc: ${escHtml(res.baseWord)}</span>`
      : '';

  if (state.loading) {
    return `
      <div class="eng-dlg-word-card" role="region" aria-label="Tra cứu nhanh từ vựng">
        <div class="eng-dlg-wl-head">
          <div class="eng-dlg-wl-title-wrap">
            <strong class="eng-dlg-wl-word">${escHtml(displayWord)}</strong>
            <span class="eng-dlg-wl-loading">Đang tra từ điển &amp; dịch nhanh...</span>
          </div>
          <button type="button" class="eng-dlg-wl-close" data-dlg-wl-close="1" title="Đóng bảng tra nhanh" aria-label="Đóng">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </div>
    `;
  }

  if (state.error || !res) {
    return `
      <div class="eng-dlg-word-card" role="region" aria-label="Tra cứu nhanh từ vựng">
        <div class="eng-dlg-wl-head">
          <div class="eng-dlg-wl-title-wrap">
            <strong class="eng-dlg-wl-word">${escHtml(displayWord)}</strong>
            <span class="eng-dlg-wl-err">${escHtml(state.error || 'Chưa tra được nghĩa cho từ này.')}</span>
          </div>
          <button type="button" class="eng-dlg-wl-close" data-dlg-wl-close="1" title="Đóng" aria-label="Đóng">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </div>
    `;
  }

  const savedLabel = state.saving ? 'Đang lưu...' : res.inSrs ? 'Đã lưu SRS' : 'Lưu SRS';
  return `
    <div class="eng-dlg-word-card" role="region" aria-label="Tra cứu nhanh từ vựng">
      <div class="eng-dlg-wl-head">
        <div class="eng-dlg-wl-title-wrap">
          <strong class="eng-dlg-wl-word">${escHtml(res.word)}</strong>
          ${res.phonetic ? `<span class="eng-dlg-wl-ipa">${escHtml(res.phonetic)}</span>` : ''}
          ${res.pos ? `<span class="eng-dlg-wl-pos">${escHtml(res.pos)}</span>` : ''}
          ${baseHint}
        </div>
        <div class="eng-dlg-wl-actions">
          <button type="button" class="eng-ghost-btn" data-dlg-wl-speak="normal" title="Nghe phát âm chuẩn">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
            <span>Nghe</span>
          </button>
          <button type="button" class="eng-ghost-btn" data-dlg-wl-speak="slow" title="Nghe chậm 0.7x">0.7x</button>
          <button type="button" class="eng-ghost-btn eng-dlg-wl-save ${res.inSrs ? 'is-saved' : ''}" data-dlg-wl-save="1" ${state.saving || res.inSrs ? 'disabled' : ''} title="Lưu từ này vào Sổ Từ SRS">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${res.inSrs ? '<polyline points="20 6 9 17 4 12"></polyline>' : '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>'}</svg>
            <span>${savedLabel}</span>
          </button>
          <button type="button" class="eng-dlg-wl-close" data-dlg-wl-close="1" title="Đóng" aria-label="Đóng">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </div>
      <div class="eng-dlg-wl-meaning">${escHtml(res.meaningVi || 'Chưa có nghĩa Tiếng Việt')}</div>
      ${res.definitionEn ? `<div class="eng-dlg-wl-def">${escHtml(res.definitionEn)}</div>` : ''}
    </div>
  `;
}

async function handleLookupWordClick(rawWord: string, turnIdx: number) {
  const scenario = getActiveScenario();
  const turn = scenario.turns[turnIdx];
  const cleanWord = cleanClickedWordToken(rawWord);
  if (!cleanWord) return;

  // Toggle off if clicking the same active word
  if (
    activeWordLookup &&
    activeWordLookup.scenarioId === scenario.id &&
    activeWordLookup.turnIdx === turnIdx &&
    activeWordLookup.cleanWord.toLowerCase() === cleanWord.toLowerCase()
  ) {
    activeWordLookup = null;
    renderStage();
    return;
  }

  // Pronounce the clicked word instantly for natural immersion
  void speakEnglishInstant(cleanWord, slowSpeed, 'us');

  // Layer 1: Synchronous 0ms lookup (offline dict + 125 irregular verbs + localStorage cache + SRS)
  const syncHit = hostRef.onLookupWordSync?.(cleanWord) || null;
  if (syncHit) {
    ++wordLookupSeq;
    activeWordLookup = {
      scenarioId: scenario.id,
      turnIdx,
      rawWord,
      cleanWord,
      loading: false,
      saving: false,
      result: syncHit,
      error: '',
    };
    renderStage();
    return;
  }

  const reqSeq = ++wordLookupSeq;
  activeWordLookup = {
    scenarioId: scenario.id,
    turnIdx,
    rawWord,
    cleanWord,
    loading: true,
    saving: false,
    result: null,
    error: '',
  };
  renderStage();

  if (!hostRef.onLookupWord) {
    activeWordLookup = {
      ...activeWordLookup,
      loading: false,
      error: 'Chưa kết nối bộ tra từ điển nhanh.',
    };
    renderStage();
    return;
  }

  try {
    const res = await hostRef.onLookupWord(cleanWord, turn?.en || '');
    if (reqSeq !== wordLookupSeq || !activeWordLookup) return;
    if (res) {
      activeWordLookup = {
        ...activeWordLookup,
        loading: false,
        result: res,
        error: '',
      };
    } else {
      activeWordLookup = {
        ...activeWordLookup,
        loading: false,
        result: null,
        error: `Không tìm thấy nghĩa cho "${cleanWord}".`,
      };
    }
  } catch (err) {
    if (reqSeq !== wordLookupSeq || !activeWordLookup) return;
    activeWordLookup = {
      ...activeWordLookup,
      loading: false,
      result: null,
      error: err instanceof Error ? err.message : 'Lỗi tra cứu nhanh.',
    };
  }
  renderStage();
}

async function handleSaveLookedUpWord() {
  if (!activeWordLookup?.result || activeWordLookup.saving || !hostRef.onSaveWordToSrs) return;
  const targetInfo = activeWordLookup.result;
  activeWordLookup = { ...activeWordLookup, saving: true };
  renderStage();
  try {
    const ok = await hostRef.onSaveWordToSrs(targetInfo);
    if (activeWordLookup?.result) {
      activeWordLookup = {
        ...activeWordLookup,
        saving: false,
        result: { ...activeWordLookup.result, inSrs: ok || activeWordLookup.result.inSrs },
      };
    }
  } catch {
    if (activeWordLookup) {
      activeWordLookup = { ...activeWordLookup, saving: false };
    }
  }
  renderStage();
}

function loadPersistedState() {
  try {
    const rawCustom = localStorage.getItem(CUSTOM_SCENARIOS_STORAGE_KEY);
    if (rawCustom) {
      const parsed = JSON.parse(rawCustom);
      if (Array.isArray(parsed)) {
        customScenarios = parsed.filter((s) => s && typeof s.id === 'string' && Array.isArray(s.turns));
      }
    }
  } catch {
    customScenarios = [];
  }
  try {
    const rawMastered = localStorage.getItem(MASTERED_TURNS_STORAGE_KEY);
    if (rawMastered) {
      const arr = JSON.parse(rawMastered);
      if (Array.isArray(arr)) {
        arr.forEach((k) => {
          if (typeof k === 'string') masteredTurnKeys.add(k);
        });
      }
    }
  } catch {
    // ignore
  }
}

function saveCustomScenarios() {
  try {
    localStorage.setItem(CUSTOM_SCENARIOS_STORAGE_KEY, JSON.stringify(customScenarios.slice(0, 15)));
  } catch {
    // ignore quota
  }
}

function saveMasteredTurns() {
  try {
    localStorage.setItem(MASTERED_TURNS_STORAGE_KEY, JSON.stringify(Array.from(masteredTurnKeys).slice(-600)));
  } catch {
    // ignore
  }
}

function getAllScenarios(): BilingualDialogueScenario[] {
  return [...customScenarios, ...BILINGUAL_DIALOGUE_SCENARIOS, ...getExtraDialoguesSync()];
}

function updateSearchPlaceholder() {
  const inp = document.getElementById('eng-dlg-search') as HTMLInputElement | null;
  if (inp) {
    inp.placeholder = `Tìm trong ${getAllScenarios().length} hội thoại...`;
  }
}

function getActiveScenario(): BilingualDialogueScenario {
  const all = getAllScenarios();
  const base = all.find((s) => s.id === selectedScenarioId) || all[0];
  const appended = extraTurnsByScenario.get(base.id);
  if (appended && appended.length > 0) {
    return { ...base, turns: [...base.turns, ...appended] };
  }
  return base;
}

function normalizeWordsForScore(text: string): string[] {
  const contractions: Array<[RegExp, string]> = [
    [/\bdon't\b/gi, 'do not'],
    [/\bdoesn't\b/gi, 'does not'],
    [/\bdidn't\b/gi, 'did not'],
    [/\bcan't\b/gi, 'cannot'],
    [/\bwon't\b/gi, 'will not'],
    [/\bi'm\b/gi, 'i am'],
    [/\bit's\b/gi, 'it is'],
    [/\bi'll\b/gi, 'i will'],
    [/\bi'd\b/gi, 'i would'],
    [/\bi've\b/gi, 'i have'],
    [/\bwe're\b/gi, 'we are'],
    [/\byou're\b/gi, 'you are'],
    [/\bthat's\b/gi, 'that is'],
    [/\bwhat's\b/gi, 'what is'],
    [/\blet's\b/gi, 'let us'],
  ];
  let clean = text.toLowerCase();
  for (const [re, rep] of contractions) {
    clean = clean.replace(re, rep);
  }
  return clean
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

function gradeTurnSpeech(targetEn: string, spoken: string): TurnMicResult {
  const targetWords = normalizeWordsForScore(targetEn);
  const spokenPool = normalizeWordsForScore(spoken);
  const used = new Array<boolean>(spokenPool.length).fill(false);
  let scoreSum = 0;

  const tokens = targetWords.map((tok) => {
    const exactIdx = spokenPool.findIndex((s, i) => !used[i] && s === tok);
    if (exactIdx !== -1) {
      used[exactIdx] = true;
      scoreSum += 1;
      return { word: tok, status: 'hit' as const };
    }
    if (tok.length >= 4) {
      const closeIdx = spokenPool.findIndex((s, i) => !used[i] && levenshtein(s, tok) <= 1);
      if (closeIdx !== -1) {
        used[closeIdx] = true;
        scoreSum += 0.65;
        return { word: tok, status: 'close' as const };
      }
    }
    return { word: tok, status: 'miss' as const };
  });

  const pct = targetWords.length > 0 ? Math.round((scoreSum / targetWords.length) * 100) : 0;
  return { transcript: spoken, pct, tokens };
}

function stopInlineMic() {
  activeMicTurnIdx = -1;
  inlineMicStatus = '';
  if (inlineRec) {
    try {
      inlineRec.stop();
    } catch { }
    inlineRec = null;
  }
}

export function stopBilingualDialoguePlayback() {
  playSessionToken++;
  playSeqMode = 'none';
  activePlayingTurnIdx = -1;
  stopInlineMic();
  stopDuckVoiceTts();
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function playSingleTurnBilingual(
  turn: BilingualDialogueTurn,
  idx: number,
  includeVi: boolean,
  forceSlow?: boolean
) {
  stopBilingualDialoguePlayback();
  const myToken = ++playSessionToken;
  activePlayingTurnIdx = idx;
  playSeqMode = includeVi ? 'bilingual' : 'en';
  renderStage();

  const useSlow = forceSlow !== undefined ? forceSlow : slowSpeed;
  if (!includeVi) {
    await speakEnglishInstant(turn.en, useSlow, 'us');
  } else {
    await speakEnglishTts(turn.en, useSlow);
    if (myToken !== playSessionToken) return;
    await delayMs(220);
    if (myToken !== playSessionToken) return;
    await speakVietnameseTts(turn.vi, { channel: 'english' });
  }

  if (myToken === playSessionToken) {
    activePlayingTurnIdx = -1;
    playSeqMode = 'none';
    renderStage();
  }
}

async function startSequencePlayback(mode: 'en' | 'bilingual', startIdx = 0) {
  if (playSeqMode === mode && activePlayingTurnIdx >= 0) {
    stopBilingualDialoguePlayback();
    renderStage();
    return;
  }
  stopBilingualDialoguePlayback();
  const scenario = getActiveScenario();
  const myToken = ++playSessionToken;
  playSeqMode = mode;

  for (let i = startIdx; i < scenario.turns.length; i++) {
    if (myToken !== playSessionToken) return;
    const turn = scenario.turns[i];
    activePlayingTurnIdx = i;
    renderStage();

    const bubbleEl = document.getElementById(`eng-dlg-turn-${i}`);
    bubbleEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    if (practiceMode === 'roleplay_b' && turn.speaker === 'B') {
      playSeqMode = 'none';
      inlineMicStatus =
        'Lượt của bạn (Vai B)! Nhấn "Nói Thử" để đọc câu này bằng Micro hoặc nhấn "Nghe" để nghe mẫu.';
      renderStage();
      return;
    }

    await speakEnglishTts(turn.en, slowSpeed);
    if (myToken !== playSessionToken) return;

    if (mode === 'bilingual') {
      await delayMs(240);
      if (myToken !== playSessionToken) return;
      await speakVietnameseTts(turn.vi, { channel: 'english' });
      if (myToken !== playSessionToken) return;
    }

    await delayMs(400);
  }

  if (myToken === playSessionToken) {
    playSeqMode = 'none';
    activePlayingTurnIdx = -1;
    renderStage();
  }
}

function toggleInlineMicForTurn(turnIdx: number) {
  const scenario = getActiveScenario();
  const turn = scenario.turns[turnIdx];
  if (!turn) return;

  if (activeMicTurnIdx === turnIdx && inlineRec) {
    stopInlineMic();
    renderStage();
    return;
  }

  stopBilingualDialoguePlayback();

  const SpeechCtor =
    (window as unknown as { SpeechRecognition?: new () => SpeechRecLike }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecLike }).webkitSpeechRecognition;

  if (!SpeechCtor) {
    inlineMicStatus =
      'WebView chưa bật Web Speech API trực tiếp — đang mở tab Luyện Nói đầy đủ cho câu này.';
    renderStage();
    hostRef.onPracticeSpeakingDeep?.(turn.en, `${scenario.titleVi} — ${turn.vi}`);
    return;
  }

  try {
    const rec = new SpeechCtor();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    inlineRec = rec;
    activeMicTurnIdx = turnIdx;
    activePlayingTurnIdx = turnIdx;
    inlineMicStatus = 'Đang nghe giọng Tiếng Anh của bạn (en-US)... Hãy đọc rõ câu này!';
    renderStage();

    let latestTranscript = '';
    rec.onresult = (ev) => {
      const parts: string[] = [];
      for (let i = 0; i < ev.results.length; i++) {
        const seg = ev.results[i]?.[0]?.transcript;
        if (seg) parts.push(seg);
      }
      latestTranscript = parts.join(' ').trim();
      if (latestTranscript) {
        const res = gradeTurnSpeech(turn.en, latestTranscript);
        turnMicResults.set(`${scenario.id}:${turnIdx}`, res);
        if (res.pct >= 75) {
          const mKey = `${scenario.id}:${turnIdx}`;
          if (!masteredTurnKeys.has(mKey)) {
            masteredTurnKeys.add(mKey);
            saveMasteredTurns();
            hostRef.onTurnMastered?.();
          }
        }
        renderStage();
      }
    };

    rec.onerror = (ev) => {
      const errCode = ev?.error || 'unknown';
      inlineMicStatus =
        errCode === 'not-allowed'
          ? 'Chưa cấp quyền Micro. Hãy cấp quyền Micro cho ứng dụng hoặc mở "Chi tiết -> Luyện Sâu".'
          : errCode === 'no-speech'
            ? 'Không nghe thấy giọng nói. Hãy nhấn lại "Nói Thử" và đọc to rõ hơn.'
            : `Lỗi nhận diện giọng (${errCode}). Bạn có thể mở "Chi tiết -> Luyện Sâu" để thu âm dự phòng.`;
      activeMicTurnIdx = -1;
      inlineRec = null;
      renderStage();
    };

    rec.onend = () => {
      const finishedIdx = activeMicTurnIdx;
      activeMicTurnIdx = -1;
      inlineRec = null;
      const key = `${scenario.id}:${finishedIdx}`;
      const res = turnMicResults.get(key);
      if (res) {
        inlineMicStatus =
          res.pct >= 75
            ? `Đạt ${res.pct}% — Phát âm rất tốt!`
            : `Đạt ${res.pct}% — Nhấn vào từ màu đỏ/vàng để nghe chậm 0.7x và thử lại.`;
      } else if (!inlineMicStatus) {
        inlineMicStatus = 'Đã dừng thu âm.';
      }
      renderStage();
      renderSidebar();

      if (
        practiceMode === 'roleplay_b' &&
        res &&
        res.pct >= 70 &&
        finishedIdx >= 0 &&
        finishedIdx + 1 < scenario.turns.length
      ) {
        window.setTimeout(() => {
          void startSequencePlayback('en', finishedIdx + 1);
        }, 700);
      }
    };

    rec.start();
  } catch {
    inlineMicStatus = 'Không khởi tạo được Micro trực tiếp. Mở "Chi tiết -> Luyện Sâu" để thu âm.';
    activeMicTurnIdx = -1;
    inlineRec = null;
    renderStage();
  }
}

function getScenarioMasteredCount(scenario: BilingualDialogueScenario): number {
  let count = 0;
  for (let i = 0; i < scenario.turns.length; i++) {
    if (masteredTurnKeys.has(`${scenario.id}:${i}`)) count++;
  }
  return count;
}

function renderSidebar() {
  const listEl = document.getElementById('eng-dlg-list');
  const catSelectEl = document.getElementById('eng-dlg-cat-select') as HTMLSelectElement | null;
  const statusEl = document.getElementById('eng-dlg-ai-status');
  const aiPanelEl = document.getElementById('eng-dlg-ai-drawer');
  const aiToggleBtn = document.getElementById('btn-dlg-toggle-ai');
  if (!listEl) return;

  const all = getAllScenarios();
  if (catSelectEl) {
    const prev = activeCategory;
    catSelectEl.innerHTML = DIALOGUE_CATEGORIES.map((cat) => {
      const count = cat.id === 'all' ? all.length : all.filter((s) => s.category === cat.id).length;
      return `<option value="${cat.id}" ${prev === cat.id ? 'selected' : ''}>${escHtml(cat.label)} (${count})</option>`;
    }).join('');
  }

  if (aiPanelEl) {
    aiPanelEl.style.display = aiCreatorExpanded ? 'flex' : 'none';
  }
  if (aiToggleBtn) {
    aiToggleBtn.classList.toggle('active', aiCreatorExpanded);
  }

  if (statusEl) {
    statusEl.textContent = aiStatusMessage;
    statusEl.style.display = aiStatusMessage ? 'block' : 'none';
  }

  const q = sidebarSearchQuery.trim().toLowerCase();
  const filtered = all.filter((sc) => {
    if (activeCategory !== 'all' && sc.category !== activeCategory) return false;
    if (!q) return true;
    const hay = `${sc.titleVi} ${sc.titleEn} ${sc.contextVi} ${sc.categoryLabelVi} ${sc.level}`.toLowerCase();
    return hay.includes(q);
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="eng-dlg-empty-list">Không tìm thấy hội thoại khớp "${escHtml(sidebarSearchQuery)}". Hãy nhấn "AI Tạo" ở trên để sinh ngay hội thoại mới cho chủ đề này!</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((sc) => {
      const isSelected = sc.id === selectedScenarioId;
      const done = getScenarioMasteredCount(sc);
      const total = sc.turns.length;
      return `
        <button class="eng-dlg-item ${isSelected ? 'active' : ''}" data-dlg-id="${escHtml(sc.id)}" type="button">
          <div class="eng-dlg-item-top">
            ${renderSidebarSceneDotHtml(sc.titleEn, sc.category, sc.level)}
            <span class="badge eng-dlg-lvl">${escHtml(sc.level)}</span>
            <span class="eng-dlg-cat-tag">${escHtml(sc.isAiGenerated ? 'AI Tự Tạo' : sc.categoryLabelVi)}</span>
            <span class="eng-dlg-prog">${done}/${total}</span>
          </div>
          <div class="eng-dlg-item-en-main">${escHtml(sc.titleEn)}</div>
          <div class="eng-dlg-item-vi-sub">${escHtml(sc.titleVi)}</div>
        </button>
      `;
    })
    .join('');

  listEl.querySelectorAll<HTMLButtonElement>('[data-dlg-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopBilingualDialoguePlayback();
      selectedScenarioId = btn.getAttribute('data-dlg-id') || BILINGUAL_DIALOGUE_SCENARIOS[0].id;
      expandedTurnIndices.clear();
      activeWordLookup = null;
      inlineMicStatus = '';
      renderSidebar();
      renderStage();
    });
  });
}

function renderStage() {
  const stageEl = document.getElementById('eng-dlg-stage');
  if (!stageEl) return;

  const scenario = getActiveScenario();
  const isSameScenario = lastRenderedScenarioId === scenario.id;
  const prevTranscript = stageEl.querySelector<HTMLElement>('.eng-dlg-transcript');
  const prevTranscriptScrollTop = isSameScenario && prevTranscript ? prevTranscript.scrollTop : 0;
  const prevStageScrollTop = isSameScenario ? stageEl.scrollTop : 0;
  lastRenderedScenarioId = scenario.id;
  triggerScenarioWordPrefetch(scenario);
  const isPlayingEn = playSeqMode === 'en' && activePlayingTurnIdx >= 0;
  const isPlayingBi = playSeqMode === 'bilingual' && activePlayingTurnIdx >= 0;

  const turnsHtml = scenario.turns
    .map((turn, idx) => {
      const isRoleB = turn.speaker === 'B';
      const isActive = activePlayingTurnIdx === idx;
      const isMicOn = activeMicTurnIdx === idx;
      const mKey = `${scenario.id}:${idx}`;
      const isMastered = masteredTurnKeys.has(mKey);
      const micRes = turnMicResults.get(mKey);
      const isExpanded = displayMode === 'all_details' || expandedTurnIndices.has(idx);
      const isReflexMode = displayMode === 'vi_reflex';

      const micTokensHtml = micRes
        ? `
          <div class="eng-dlg-mic-result">
            <div class="eng-dlg-mic-head">
              <span class="eng-dlg-mic-score ${micRes.pct >= 75 ? 'is-good' : micRes.pct >= 50 ? 'is-mid' : 'is-low'}">Độ khớp: ${micRes.pct}%</span>
              <span class="eng-dlg-mic-heard">Bạn nói: "${escHtml(micRes.transcript)}"</span>
            </div>
            <div class="eng-dlg-mic-tokens">
              ${micRes.tokens
                .map(
                  (t) =>
                    `<button class="eng-dlg-tok eng-tok-${t.status}" data-dlg-tok="${escHtml(t.word)}" data-dlg-tok-slow="${t.status !== 'hit' ? '1' : '0'}" type="button" title="Nhấn để nghe lại từ này">${escHtml(t.word)}</button>`
                )
                .join('')}
            </div>
          </div>
        `
        : '';

      const detailDrawerHtml = isExpanded
        ? `
          <div class="eng-dlg-detail-drawer">
            ${
              isReflexMode
                ? `<div class="eng-dlg-detail-en-reveal">
                     <span class="eng-dlg-detail-label">Đáp án Tiếng Anh (nhấn từng từ để tra nhanh):</span>
                     <div class="eng-dlg-en-text">${renderClickableEnglishSentence(turn.en, idx, scenario.id)}</div>
                   </div>`
                : ''
            }
            <div class="eng-dlg-detail-row">
              <span class="eng-dlg-detail-label">IPA:</span>
              <span class="eng-dlg-ipa-text">${escHtml(turn.ipa)}</span>
            </div>
            ${
              !isReflexMode
                ? `<div class="eng-dlg-detail-row">
                     <span class="eng-dlg-detail-label">Tiếng Việt:</span>
                     <span class="eng-dlg-detail-vi">${escHtml(turn.vi)}</span>
                   </div>`
                : ''
            }
            <div class="eng-dlg-detail-row">
              <span class="eng-dlg-detail-label">Cụm ăn điểm:</span>
              <button class="eng-dlg-phrase-chip" data-dlg-phrase="${escHtml(turn.keyPhrase)}" type="button" title="Nhấn để nghe cụm câu này">
                <strong>${escHtml(turn.keyPhrase)}</strong>
              </button>
            </div>
            <div class="eng-dlg-tip-line"><strong>Mẹo phát âm &amp; ngữ điệu:</strong> ${escHtml(turn.tipVi)}</div>
            <div class="eng-dlg-detail-extra-actions">
              <button class="btn-mini-action" data-dlg-play-bi="${idx}" type="button" title="Nghe câu Tiếng Anh rồi tự đọc nghĩa Tiếng Việt">Nghe Song Ngữ (EN → VI)</button>
              <button class="btn-mini-action" data-dlg-deep-mic="${idx}" type="button" title="Mở câu này trong tab Luyện Nói & AI Sửa Phát Âm">Mở Luyện Mic Sâu</button>
            </div>
          </div>
        `
        : '';

      return `
        <div id="eng-dlg-turn-${idx}" class="eng-dlg-bubble ${isRoleB ? 'is-b' : 'is-a'} ${isActive ? 'is-playing' : ''} ${isExpanded ? 'is-expanded' : ''} ${practiceMode === 'roleplay_b' && isRoleB ? 'is-user-turn' : ''}">
          <div class="eng-dlg-compact-top">
            <div class="eng-dlg-speaker-wrap">
              <span class="eng-dlg-avatar ${isRoleB ? 'is-b' : 'is-a'}">${turn.speaker}</span>
              <span class="eng-dlg-speaker-name">${escHtml(turn.speakerLabel)}</span>
              ${isMastered ? '<span class="eng-dlg-done-dot" title="Đã luyện nói đạt >= 75%">Đạt</span>' : ''}
            </div>

            <div class="eng-dlg-ghost-actions">
              <button class="eng-ghost-btn" data-dlg-play-en="${idx}" type="button" title="Nghe câu Tiếng Anh">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
                <span>Nghe</span>
              </button>
              <button class="eng-ghost-btn" data-dlg-play-slow="${idx}" type="button" title="Nghe chậm 0.7x">0.7x</button>
              <button class="eng-ghost-btn ${isMicOn ? 'is-recording' : 'is-mic'}" data-dlg-mic="${idx}" type="button" title="Đọc to câu này để chấm khớp từng từ">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path></svg>
                <span>${isMicOn ? 'Dừng' : 'Nói'}</span>
              </button>
              <button class="eng-ghost-btn eng-dlg-expand-btn ${isExpanded ? 'active' : ''}" data-dlg-toggle-detail="${idx}" type="button" title="${isExpanded ? 'Thu gọn chi tiết câu' : 'Mở rộng xem IPA, dịch Tiếng Việt, cụm từ & mẹo phát âm'}">
                <span>${isExpanded ? 'Thu gọn' : 'Chi tiết'}</span>
                <svg class="eng-dlg-chevron ${isExpanded ? 'open' : ''}" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>
              </button>
            </div>
          </div>

          <div class="eng-dlg-primary-line ${isReflexMode ? 'is-clickable-row' : ''}" ${isReflexMode ? `data-dlg-toggle-detail="${idx}" title="Nhấn để mở đáp án Tiếng Anh"` : ''}>
            ${
              isReflexMode
                ? `<div class="eng-dlg-reflex-vi">${escHtml(turn.vi)}</div>`
                : `<div class="eng-dlg-en-text">${renderClickableEnglishSentence(turn.en, idx, scenario.id)}</div>`
            }
          </div>

          ${renderWordLookupCardHtml(idx, scenario.id)}
          ${detailDrawerHtml}
          ${micTokensHtml}
        </div>
      `;
    })
    .join('');

  stageEl.innerHTML = `
    <div class="eng-dlg-stage-head">
      <div class="eng-dlg-stage-title-row">
        <div class="eng-dlg-title-col">
          <div class="eng-dlg-stage-title">
            <span class="eng-dlg-lvl-chip">${escHtml(scenario.level)}</span>
            <span>${escHtml(scenario.titleEn)}</span>
          </div>
          <div class="eng-dlg-stage-context">${escHtml(scenario.titleVi)} &middot; ${escHtml(scenario.contextVi)} &middot; <span class="eng-dlg-word-tip">Nhấn vào từng từ Tiếng Anh để tra dịch nhanh</span></div>
        </div>
        <div class="eng-dlg-play-bar">
          <button id="btn-dlg-toggle-banner" class="eng-ghost-pill ${isSceneBannerEnabled() ? 'active' : ''}" type="button" title="Bật/Tắt ảnh minh họa ngữ cảnh cho hội thoại &amp; truyện">${isSceneBannerEnabled() ? 'Ảnh: Bật' : 'Ảnh: Tắt'}</button>
          <button id="btn-dlg-speed" class="eng-ghost-pill ${slowSpeed ? 'active' : ''}" type="button" title="Tốc độ đọc">${slowSpeed ? '0.7x' : '1.0x'}</button>
          <button id="btn-dlg-play-all-en" class="eng-primary-pill ${isPlayingEn ? 'is-stop' : ''}" type="button">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>
            <span>${isPlayingEn ? 'Dừng' : practiceMode === 'roleplay_b' ? 'Đóng Vai' : 'Phát Cả Bài'}</span>
          </button>
          <button id="btn-dlg-play-all-bi" class="eng-ghost-pill ${isPlayingBi ? 'is-stop' : ''}" type="button" title="Đọc luân phiên Tiếng Anh rồi Tiếng Việt">${isPlayingBi ? 'Dừng' : 'EN → VI'}</button>
        </div>
      </div>

      <div class="eng-dlg-controls-bar">
        <div class="eng-seg-track" role="tablist" aria-label="Chế độ hiển thị hội thoại">
          <button class="eng-seg-btn ${displayMode === 'en_clean' ? 'active' : ''}" data-dlg-display="en_clean" type="button">Tiếng Anh</button>
          <button class="eng-seg-btn ${displayMode === 'all_details' ? 'active' : ''}" data-dlg-display="all_details" type="button">Mở Chi Tiết</button>
          <button class="eng-seg-btn ${displayMode === 'vi_reflex' ? 'active' : ''}" data-dlg-display="vi_reflex" type="button">Phản Xạ Việt→Anh</button>
        </div>

        <div class="eng-seg-track" role="tablist" aria-label="Chế độ luyện tập">
          <button class="eng-seg-btn ${practiceMode === 'listen' ? 'active' : ''}" data-dlg-practice="listen" type="button">Nghe &amp; Nhại</button>
          <button class="eng-seg-btn ${practiceMode === 'roleplay_b' ? 'active' : ''}" data-dlg-practice="roleplay_b" type="button">Đóng Vai Bạn (B)</button>
        </div>
      </div>

      ${inlineMicStatus ? `<div class="eng-dlg-status-banner">${escHtml(inlineMicStatus)}</div>` : ''}
    </div>

    <div class="eng-dlg-transcript">
      ${buildSceneBannerHtml({
        prefix: 'dlg',
        itemKey: `dlg:${scenario.id}`,
        titleEn: scenario.titleEn,
        titleVi: scenario.titleVi,
        category: scenario.category,
        level: scenario.level,
        extraText: scenario.contextVi,
      })}
      ${turnsHtml}
      ${
        hostRef.onContinueAiDialogue
          ? `<div class="eng-ai-continue-bar">
              <button id="btn-dlg-ai-continue" class="eng-ghost-pill eng-ai-continue-btn" type="button" ${isContinuingAi ? 'disabled' : ''}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 4.7L19 9.5l-4.2 3.1L16 18l-4-2.8L8 18l1.2-5.4L5 9.5l5.1-1.8L12 3z"></path></svg>
                <span>${isContinuingAi ? 'AI đang viết tiếp 2 câu...' : '+ AI Viết Tiếp (+2 câu hội thoại)'}</span>
              </button>
              ${aiContinueError ? `<span class="eng-ai-continue-err">${escHtml(aiContinueError)}</span>` : ''}
            </div>`
          : ''
      }
    </div>
  `;

  // Preserve transcript scroll position on in-place interactions (word lookup, expand detail, mic check, SRS save)
  const nextTranscript = stageEl.querySelector<HTMLElement>('.eng-dlg-transcript');
  if (isSameScenario) {
    if (nextTranscript) nextTranscript.scrollTop = prevTranscriptScrollTop;
    stageEl.scrollTop = prevStageScrollTop;
    if (activeWordLookup && nextTranscript) {
      const cardEl = nextTranscript.querySelector<HTMLElement>('.eng-dlg-word-card');
      if (cardEl) {
        const scRect = nextTranscript.getBoundingClientRect();
        const cardRect = cardEl.getBoundingClientRect();
        if (cardRect.bottom > scRect.bottom - 8) {
          nextTranscript.scrollTop += cardRect.bottom - scRect.bottom + 14;
        }
      }
    }
  } else {
    if (nextTranscript) nextTranscript.scrollTop = 0;
    stageEl.scrollTop = 0;
  }

  // Bind display & practice toggles
  stageEl.querySelectorAll<HTMLButtonElement>('[data-dlg-display]').forEach((btn) => {
    btn.addEventListener('click', () => {
      displayMode = (btn.getAttribute('data-dlg-display') as DisplayMode) || 'en_clean';
      expandedTurnIndices.clear();
      renderStage();
    });
  });

  stageEl.querySelectorAll<HTMLButtonElement>('[data-dlg-practice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopBilingualDialoguePlayback();
      practiceMode = (btn.getAttribute('data-dlg-practice') as PracticeMode) || 'listen';
      inlineMicStatus =
        practiceMode === 'roleplay_b'
          ? 'Chế độ Đóng Vai B: Nhấn "Bắt Đầu Đóng Vai" — máy đọc Vai A rồi dừng chờ bạn nói Vai B bằng Micro!'
          : '';
      renderStage();
    });
  });

  document.getElementById('btn-dlg-toggle-banner')?.addEventListener('click', () => {
    setSceneBannerEnabled(!isSceneBannerEnabled());
    renderStage();
  });

  bindSceneBannerEvents(
    stageEl,
    {
      prefix: 'dlg',
      itemKey: `dlg:${scenario.id}`,
      titleEn: scenario.titleEn,
      titleVi: scenario.titleVi,
      category: scenario.category,
      level: scenario.level,
      extraText: scenario.contextVi,
    },
    () => renderStage()
  );

  document.getElementById('btn-dlg-speed')?.addEventListener('click', () => {
    slowSpeed = !slowSpeed;
    renderStage();
  });

  document.getElementById('btn-dlg-play-all-en')?.addEventListener('click', () => {
    void startSequencePlayback('en', 0);
  });

  document.getElementById('btn-dlg-play-all-bi')?.addEventListener('click', () => {
    void startSequencePlayback('bilingual', 0);
  });

  // Bind per-turn expand/collapse detail toggle
  stageEl.querySelectorAll<HTMLElement>('[data-dlg-toggle-detail]').forEach((el) => {
    el.addEventListener('click', () => {
      const idx = Number(el.getAttribute('data-dlg-toggle-detail'));
      if (Number.isNaN(idx)) return;
      if (displayMode === 'all_details') {
        // Switching out of all_details keeps all other turns expanded except the toggled one
        displayMode = 'en_clean';
        scenario.turns.forEach((_, i) => {
          if (i !== idx) expandedTurnIndices.add(i);
        });
      } else if (expandedTurnIndices.has(idx)) {
        expandedTurnIndices.delete(idx);
      } else {
        expandedTurnIndices.add(idx);
      }
      renderStage();
    });
  });

  // Bind turn playback & mic buttons
  stageEl.querySelectorAll<HTMLButtonElement>('[data-dlg-play-en]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-dlg-play-en'));
      const turn = scenario.turns[idx];
      if (turn) void playSingleTurnBilingual(turn, idx, false, slowSpeed);
    });
  });

  stageEl.querySelectorAll<HTMLButtonElement>('[data-dlg-play-slow]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-dlg-play-slow'));
      const turn = scenario.turns[idx];
      if (turn) void playSingleTurnBilingual(turn, idx, false, true);
    });
  });

  stageEl.querySelectorAll<HTMLButtonElement>('[data-dlg-play-bi]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-dlg-play-bi'));
      const turn = scenario.turns[idx];
      if (turn) void playSingleTurnBilingual(turn, idx, true, slowSpeed);
    });
  });

  stageEl.querySelectorAll<HTMLButtonElement>('[data-dlg-mic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-dlg-mic'));
      if (!Number.isNaN(idx)) toggleInlineMicForTurn(idx);
    });
  });

  stageEl.querySelectorAll<HTMLButtonElement>('[data-dlg-deep-mic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-dlg-deep-mic'));
      const turn = scenario.turns[idx];
      if (turn) {
        stopBilingualDialoguePlayback();
        hostRef.onPracticeSpeakingDeep?.(turn.en, `${scenario.titleVi} — ${turn.vi}`);
      }
    });
  });

  stageEl.querySelectorAll<HTMLButtonElement>('[data-dlg-phrase]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const phrase = (btn.getAttribute('data-dlg-phrase') || '').replace(/\.\.\./g, '').split('/')[0].trim();
      if (phrase) void speakEnglishInstant(phrase, false, 'us');
    });
  });

  stageEl.querySelectorAll<HTMLButtonElement>('[data-dlg-tok]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const w = btn.getAttribute('data-dlg-tok') || '';
      const isSlow = btn.getAttribute('data-dlg-tok-slow') === '1';
      if (w) void speakEnglishInstant(w, isSlow, 'us');
    });
  });

  // Bind clickable English words for instant dictionary lookup & translation
  stageEl.querySelectorAll<HTMLButtonElement>('[data-dlg-word]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const rawWord = btn.getAttribute('data-dlg-word') || '';
      const turnIdx = Number(btn.getAttribute('data-dlg-word-turn'));
      if (rawWord && !Number.isNaN(turnIdx)) {
        void handleLookupWordClick(rawWord, turnIdx);
      }
    });
  });

  // Bind quick word lookup card actions
  stageEl.querySelector<HTMLButtonElement>('[data-dlg-wl-close]')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    activeWordLookup = null;
    renderStage();
  });

  stageEl.querySelectorAll<HTMLButtonElement>('[data-dlg-wl-speak]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const w = activeWordLookup?.result?.word || activeWordLookup?.cleanWord || '';
      const isSlow = btn.getAttribute('data-dlg-wl-speak') === 'slow';
      if (w) void speakEnglishInstant(w, isSlow, 'us');
    });
  });

  stageEl.querySelector<HTMLButtonElement>('[data-dlg-wl-save]')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    void handleSaveLookedUpWord();
  });

  stageEl.querySelector<HTMLButtonElement>('#btn-dlg-ai-continue')?.addEventListener('click', () => {
    void handleContinueAiScenario();
  });
}

async function handleContinueAiScenario() {
  if (isContinuingAi || !hostRef.onContinueAiDialogue) return;
  const scenario = getActiveScenario();
  isContinuingAi = true;
  aiContinueError = '';
  renderStage();
  try {
    const added = await hostRef.onContinueAiDialogue(scenario, 2);
    if (!added || added.length === 0) {
      aiContinueError = 'AI chưa tạo thêm được lượt nói — hãy kiểm tra cấu hình AI hoặc thử lại.';
    } else if (scenario.isAiGenerated) {
      const idx = customScenarios.findIndex((s) => s.id === scenario.id);
      if (idx !== -1) {
        customScenarios[idx] = {
          ...customScenarios[idx],
          turns: [...customScenarios[idx].turns, ...added],
        };
        saveCustomScenarios();
      }
    } else {
      const prev = extraTurnsByScenario.get(scenario.id) || [];
      extraTurnsByScenario.set(scenario.id, [...prev, ...added]);
    }
  } catch (err) {
    aiContinueError = `Lỗi mở rộng AI: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    isContinuingAi = false;
    renderSidebar();
    renderStage();
  }
}

async function handleCreateAiScenario() {
  const inputEl = document.getElementById('eng-dlg-ai-topic') as HTMLInputElement | null;
  const turnsEl = document.getElementById('eng-dlg-ai-turns') as HTMLSelectElement | null;
  const lvlEl = document.getElementById('eng-dlg-ai-level') as HTMLSelectElement | null;
  const genBtn = document.getElementById('btn-dlg-ai-create') as HTMLButtonElement | null;
  const topic = inputEl?.value.trim() || '';
  if (!topic || isGeneratingAi) return;
  if (!hostRef.onGenerateAiDialogue) return;

  const parsedTurns = Number(turnsEl?.value || aiTurnCount);
  aiTurnCount = Number.isFinite(parsedTurns) && parsedTurns >= 4 && parsedTurns <= 16 ? parsedTurns : 6;
  const lvlVal = (lvlEl?.value || aiLevelChoice) as 'auto' | 'A2' | 'B1' | 'B2' | 'C1';
  aiLevelChoice = lvlVal;

  isGeneratingAi = true;
  aiStatusMessage = `Đang nhờ AI soạn hội thoại ${aiTurnCount} câu cho chủ đề "${topic}"...`;
  if (genBtn) {
    genBtn.disabled = true;
    genBtn.textContent = 'Đang tạo...';
  }
  renderSidebar();

  try {
    const generated = await hostRef.onGenerateAiDialogue(topic, {
      turnCount: aiTurnCount,
      level: aiLevelChoice,
    });
    if (generated && generated.turns.length >= 2) {
      customScenarios = [generated, ...customScenarios].slice(0, 15);
      saveCustomScenarios();
      selectedScenarioId = generated.id;
      activeCategory = 'all';
      sidebarSearchQuery = '';
      activeWordLookup = null;
      const searchEl = document.getElementById('eng-dlg-search') as HTMLInputElement | null;
      if (searchEl) searchEl.value = '';
      expandedTurnIndices.clear();
      aiStatusMessage = `Đã tạo kịch bản "${generated.titleEn}" (${generated.turns.length} câu).`;
      if (inputEl) inputEl.value = '';
    } else {
      aiStatusMessage = 'AI chưa trả về đúng định dạng — hãy thử lại với chủ đề ngắn gọn hơn.';
    }
  } catch (err) {
    aiStatusMessage = `Không tạo được hội thoại AI: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    isGeneratingAi = false;
    if (genBtn) {
      genBtn.disabled = false;
      genBtn.textContent = 'Tạo';
    }
    renderSidebar();
    renderStage();
  }
}

export function initBilingualDialogueTab(host: BilingualDialogueHost) {
  hostRef = host;
  if (initialized) return;
  const pane = document.getElementById('eng-pane-dialogue');
  if (!pane) return;
  initialized = true;

  loadPersistedState();

  pane.innerHTML = `
    <div class="eng-dlg-layout">
      <aside class="eng-dlg-sidebar">
        <div class="eng-dlg-side-toolbar">
          <input id="eng-dlg-search" class="dash-input eng-dlg-search-inp" type="text" placeholder="Tìm trong ${BILINGUAL_DIALOGUE_SCENARIOS.length} hội thoại..." autocomplete="off" />
          <div class="eng-dlg-side-row2">
            <select id="eng-dlg-cat-select" class="dash-select eng-dlg-cat-select" aria-label="Lọc danh mục hội thoại"></select>
            <button id="btn-dlg-toggle-ai" class="eng-ghost-pill" type="button" title="Mở khung nhờ AI soạn thêm kịch bản theo chủ đề bất kỳ">+ AI Tạo</button>
          </div>
          <div id="eng-dlg-ai-drawer" class="eng-dlg-ai-drawer" style="display: none;">
            <input id="eng-dlg-ai-topic" class="dash-input eng-dlg-ai-topic-inp" type="text" placeholder="Nhập chủ đề (vd: Phỏng vấn Data, Mua nhà)..." autocomplete="off" />
            <div class="eng-dlg-ai-config-row">
              <select id="eng-dlg-ai-turns" class="dash-select eng-dlg-ai-select" aria-label="Số câu hội thoại" title="Chọn số câu (lượt nói) AI sẽ tạo">
                <option value="4">4 câu</option>
                <option value="6" selected>6 câu</option>
                <option value="8">8 câu</option>
                <option value="10">10 câu</option>
                <option value="12">12 câu</option>
              </select>
              <select id="eng-dlg-ai-level" class="dash-select eng-dlg-ai-select" aria-label="Trình độ CEFR" title="Chọn trình độ Tiếng Anh">
                <option value="auto" selected>Cấp: Tự động</option>
                <option value="A2">Cấp A2</option>
                <option value="B1">Cấp B1</option>
                <option value="B2">Cấp B2</option>
                <option value="C1">Cấp C1</option>
              </select>
              <button id="btn-dlg-ai-create" class="eng-primary-pill" type="button" style="flex-shrink: 0;">Tạo</button>
            </div>
            <div class="eng-ai-quick-chips">
              ${QUICK_AI_DIALOGUE_IDEAS.map(
                (idea) =>
                  `<button type="button" class="eng-ai-quick-chip" data-dlg-ai-chip="${escHtml(idea)}" title="Bấm để điền nhanh & tạo ngay bằng AI">${escHtml(idea)}</button>`
              ).join('')}
            </div>
          </div>
          <div id="eng-dlg-ai-status" class="eng-dlg-ai-status" style="display: none;"></div>
        </div>

        <div id="eng-dlg-list" class="eng-dlg-list"></div>
      </aside>

      <section id="eng-dlg-stage" class="eng-dlg-stage"></section>
    </div>
  `;

  const searchInput = document.getElementById('eng-dlg-search') as HTMLInputElement | null;
  searchInput?.addEventListener('input', () => {
    sidebarSearchQuery = searchInput.value;
    renderSidebar();
  });

  const catSelect = document.getElementById('eng-dlg-cat-select') as HTMLSelectElement | null;
  catSelect?.addEventListener('change', () => {
    activeCategory = (catSelect.value as 'all' | DialogueCategoryId) || 'all';
    renderSidebar();
  });

  document.getElementById('btn-dlg-toggle-ai')?.addEventListener('click', () => {
    aiCreatorExpanded = !aiCreatorExpanded;
    renderSidebar();
    if (aiCreatorExpanded) {
      window.setTimeout(() => document.getElementById('eng-dlg-ai-topic')?.focus(), 20);
    }
  });

  document.getElementById('eng-dlg-ai-turns')?.addEventListener('change', (ev) => {
    const val = Number((ev.target as HTMLSelectElement).value);
    if (Number.isFinite(val) && val >= 4 && val <= 16) aiTurnCount = val;
  });

  document.getElementById('eng-dlg-ai-level')?.addEventListener('change', (ev) => {
    aiLevelChoice = ((ev.target as HTMLSelectElement).value as 'auto' | 'A2' | 'B1' | 'B2' | 'C1') || 'auto';
  });

  document.getElementById('btn-dlg-ai-create')?.addEventListener('click', () => {
    void handleCreateAiScenario();
  });

  document.getElementById('eng-dlg-ai-topic')?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      void handleCreateAiScenario();
    }
  });

  pane.querySelectorAll<HTMLButtonElement>('[data-dlg-ai-chip]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const idea = chip.dataset.dlgAiChip || '';
      const inp = document.getElementById('eng-dlg-ai-topic') as HTMLInputElement | null;
      if (inp && idea) {
        inp.value = idea;
        void handleCreateAiScenario();
      }
    });
  });

  renderSidebar();
  renderStage();

  void preloadExtraDialogues().then((extra) => {
    if (extra.length > 0) {
      updateSearchPlaceholder();
      renderSidebar();
    }
  });
}

export function refreshBilingualDialogueTab() {
  if (!initialized) {
    initBilingualDialogueTab(hostRef);
    return;
  }
  updateSearchPlaceholder();
  renderSidebar();
  renderStage();
}
