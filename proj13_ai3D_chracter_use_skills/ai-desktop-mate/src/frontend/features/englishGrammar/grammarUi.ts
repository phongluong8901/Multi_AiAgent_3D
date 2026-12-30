import {atLevel,stage} from './grammarCatalog';
import type {Stage} from './grammarExpansion';
import { models } from './grammarDepth';
import { samples } from './grammarEngine';
import { renderAcademy, prepareAcademy, type AcademyHost } from './grammarAcademy';
import '../../styles/grammarAcademy.css';
import { comparisons } from './usageContrasts';
import { orderedChoices } from '../englishPractice';
/**
 * Interactive Textbook English Grammar Tab Controller for Duck English Coach Studio (50 Modules • A1 -> C2).
 * Features:
 * - 3 top modes: 50 Lessons + Global Formula Search, 4 Goal-Based Roadmaps, Category Weakness Diagnostics
 * - Interactive 12-Tense SVG Timeline + Dual-Track Tense Contrast Simulator
 * - Interactive 44-Sound IPA Soundboard
 * - Interactive Grammar Decision Flow (Articles, AT/ON/IN, Conditionals, V-ing vs To-V)
 * - Interactive Sentence Builder Lab (Click word tiles to construct exact sentences)
 * - Persistent Mastery Progress (localStorage), TTS playback & Shadowing bridge
 * Strictly zero emojis.
 */

import {
  ENGLISH_GRAMMAR_LESSONS,
  GRAMMAR_CATEGORIES,
  getGrammarStats,
  type GrammarCategoryId,
  type GrammarLessonItem,
  type GrammarLevel,
} from './index';
import {
  GRAMMAR_DECISION_TREES,
  IPA_44_PHONEMES,
  SENTENCE_BUILDER_CHALLENGES,
  TENSE_CONTRAST_PAIRS,
  TWELVE_TENSE_NODES,
  renderTenseContrastSvg,
  renderTenseTimelineSvg,
  type SentenceBuilderItem,
  type TenseNodeSpec,
} from './interactiveWidgets';
import {
  GRAMMAR_ROADMAP_TRACKS,
  type GrammarRoadmapTrackId,
} from './grammarRoadmaps';
import { renderReferenceHub } from './referenceUi';
import { speakEnglishInstant } from '../voiceTts';
import {
  getExamplesBankCount,
  mineGrammarExamplesFromBank,
  preloadExamplesBank,
} from './offlineBanksLoader';
import { lookupQuickWordSync, preloadMassiveOfflineDict } from './quickWordDict';
import {
  buildLessonSymbolGlossaryHtml,
  renderVisualFormulaHtml,
  type FormulaDisplayMode,
} from './formulaVisualizer';

type GrammarInnerTab = 'method' | 'tables' | 'mistakes' | 'examples' | 'drill';
type GrammarViewMode = 'academy' | 'lessons' | 'roadmaps' | 'diagnostics' | 'reference';
type LevelFilter = 'all' | GrammarLevel | Stage;

export interface GrammarTabDeps {
  academy?:Omit<AcademyHost,'book'>;
  onAskAi?: (lesson: GrammarLessonItem) => Promise<string>;
  onPracticeSpeaking?: (sentenceEn: string, noteVi: string) => void;
}

const GRAMMAR_PROGRESS_STORAGE_KEY = 'mate_eng_grammar_progress_v1';
const FORMULA_PREFS_STORAGE_KEY = 'mate_eng_formula_prefs_v1';

interface SavedGrammarProgress {
  drillAnswers: Record<string, number>;
  completedIds: string[];
}

let depsRef: GrammarTabDeps = {};
let initialized = false;
let activeViewMode: GrammarViewMode = 'academy';
let activeRoadmapTrack: GrammarRoadmapTrackId = 'foundation';
let activeCategory: GrammarCategoryId = 'all';
let activeLevel: LevelFilter = 'all';
let onlyUncompleted = false;
let searchQuery = '';
let activeLessonId: string = ENGLISH_GRAMMAR_LESSONS[0]?.id || '';
let activeInnerTab: GrammarInnerTab = 'method';

// Visual Formula Display Preferences
let formulaDisplayMode: FormulaDisplayMode = 'blocks';
let formulaShowViLabels = true;
let formulaGlossaryOpen = false;

function loadFormulaPrefs(): void {
  try {
    const raw = localStorage.getItem(FORMULA_PREFS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { mode?: FormulaDisplayMode; showVi?: boolean };
    if (parsed.mode === 'blocks' || parsed.mode === 'compact') {
      formulaDisplayMode = parsed.mode;
    }
    if (typeof parsed.showVi === 'boolean') {
      formulaShowViLabels = parsed.showVi;
    }
  } catch {
    // ignore storage errors
  }
}

function saveFormulaPrefs(): void {
  try {
    localStorage.setItem(
      FORMULA_PREFS_STORAGE_KEY,
      JSON.stringify({ mode: formulaDisplayMode, showVi: formulaShowViLabels })
    );
  } catch {
    // ignore storage errors
  }
}

// Active Recall & Collapsible Lab States
let recallBlindMode = false;
const revealedRecallIndices = new Set<number>();
let widgetCollapsed = false;
const aiCacheByLesson = new Map<string, string>();
let aiDrawerVisible = false;
let aiLoadingLessonId = '';

// Grammar Examples Tab State (19K Bilingual Bank + 0ms Clickable Word Lookup)
let examplesSearchQuery = '';
let examplesHideVi = false;
const examplesRevealedSet = new Set<string>();
const examplesBankLimitByLesson = new Map<string, number>();
interface GrammarExWordLookup {
  lessonId: string;
  exIdx: number;
  word: string;
  baseWord?: string;
  phonetic: string;
  pos: string;
  meaningVi: string;
}
let activeExWordLookup: GrammarExWordLookup | null = null;

// Interactive Widget States
let tenseWidgetMode: 'single' | 'contrast' = 'single';
let activeTimelineTenseId = 'pres_perf';
let activeContrastPairId = TENSE_CONTRAST_PAIRS[0].id;
let activeIpaSym = 'θ';
const decisionNodeByTree: Record<string, string> = {};

// Sentence Builder State
let activeSbId = '';
let sbShuffledPool: Array<{ idx: number; text: string }> = [];
let sbPickedIndices: number[] = [];
let sbCheckedState: 'idle' | 'correct' | 'wrong' = 'idle';

const drillAnswers: Record<string, number> = {};
const completedLessonIds = new Set<string>();

function loadGrammarProgress(): void {
  try {
    const raw = localStorage.getItem(GRAMMAR_PROGRESS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<SavedGrammarProgress>;
    if (parsed.drillAnswers && typeof parsed.drillAnswers === 'object') {
      Object.entries(parsed.drillAnswers).forEach(([k, v]) => {
        if (typeof v === 'number' && Number.isFinite(v)) drillAnswers[k] = v;
      });
    }
    if (Array.isArray(parsed.completedIds)) {
      parsed.completedIds.forEach((id) => {
        if (typeof id === 'string' && id) completedLessonIds.add(id);
      });
    }
  } catch {
    // ignore corrupted localStorage
  }
}

function saveGrammarProgress(): void {
  try {
    const payload: SavedGrammarProgress = {
      drillAnswers: { ...drillAnswers },
      completedIds: Array.from(completedLessonIds),
    };
    localStorage.setItem(GRAMMAR_PROGRESS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function esc(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getFilteredLessons(): GrammarLessonItem[] {
  const q = searchQuery.trim().toLowerCase();
  return ENGLISH_GRAMMAR_LESSONS.filter((item) => {
    if (activeCategory !== 'all' && item.category !== activeCategory) return false;
    if (!atLevel(item,activeLevel)) return false;
    if (onlyUncompleted && completedLessonIds.has(item.id)) return false;
    if (!q) return true;
    const hay = [
      item.title,
      item.subtitle,
      item.textbookRef,
      item.studyMethod.join(' '),
      item.signalWords.join(' '),
      item.coreFormulas.map((f) => `${f.label} ${f.structure} ${f.exampleEn} ${f.exampleVi}`).join(' '),
      item.referenceTable ? `${item.referenceTable.title} ${item.referenceTable.rows.flat().join(' ')}` : '',
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

function getActiveLesson(filtered: GrammarLessonItem[]): GrammarLessonItem | null {
  const found = filtered.find((x) => x.id === activeLessonId);
  if (found) return found;
  if (filtered.length > 0) {
    activeLessonId = filtered[0].id;
    return filtered[0];
  }
  return null;
}

function updateStatsBadge(): void {
  const statsEl = document.getElementById('eng-gr-stats');
  if (!statsEl) return;
  const st = getGrammarStats();
  let totalCorrect = 0;
  let totalAnswered = 0;
  for (const item of ENGLISH_GRAMMAR_LESSONS) {
    item.quickDrills.forEach((q, idx) => {
      const ans = drillAnswers[`${item.id}:${idx}`];
      if (ans !== undefined) {
        totalAnswered++;
        if (ans === q.answerIndex) totalCorrect++;
      }
    });
  }
  const accPart = totalAnswered > 0 ? ` • Đúng ${Math.round((totalCorrect / totalAnswered) * 100)}%` : '';
  statsEl.textContent = `${completedLessonIds.size}/${st.lessons} bài${accPart}`;
}

function syncViewMode(): void {
  document.querySelectorAll<HTMLButtonElement>('#eng-pane-grammar [data-gr-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.grView === activeViewMode);
  });
  const navArrows = document.getElementById('eng-gr-nav-arrows');
  const panel=document.getElementById('eng-gr-academy');
  if(panel)panel.style.display=activeViewMode==='academy'?'block':'none';
  const lessonsView = document.getElementById('eng-gr-lessons-view');
  const roadmapsView = document.getElementById('eng-gr-roadmaps-view');
  const diagView = document.getElementById('eng-gr-diagnostics-view');
  const refView = document.getElementById('eng-gr-reference-view');
  if (navArrows) navArrows.style.display = activeViewMode === 'lessons' ? 'inline-flex' : 'none';
  if (lessonsView) lessonsView.style.display = activeViewMode === 'lessons' ? '' : 'none';
  if (roadmapsView) roadmapsView.style.display = activeViewMode === 'roadmaps' ? 'flex' : 'none';
  if (diagView) diagView.style.display = activeViewMode === 'diagnostics' ? 'flex' : 'none';
  if (refView) refView.style.display = activeViewMode === 'reference' ? 'flex' : 'none';
}

function renderCategorySelect(): void {
  const sel = document.getElementById('eng-gr-cat-select') as HTMLSelectElement | null;
  if (!sel) return;
  sel.innerHTML = GRAMMAR_CATEGORIES.map((cat) => {
    const cnt =
      cat.id === 'all'
        ? ENGLISH_GRAMMAR_LESSONS.length
        : ENGLISH_GRAMMAR_LESSONS.filter((x) => x.category === cat.id).length;
    return `<option value="${cat.id}" ${cat.id === activeCategory ? 'selected' : ''}>${esc(cat.label)} (${cnt})</option>`;
  }).join('');
}

function syncFilterControls(filteredCount: number): void {
  const lvlSel = document.getElementById('eng-gr-level-select') as HTMLSelectElement | null;
  if (lvlSel) lvlSel.value = activeLevel;
  const uncompBtn = document.getElementById('btn-eng-gr-uncompleted');
  if (uncompBtn) uncompBtn.classList.toggle('active', onlyUncompleted);
  const cntEl = document.getElementById('eng-gr-filter-count');
  if (cntEl) cntEl.textContent = `${filteredCount} chuyên đề`;
}

function setInnerTab(tab: GrammarInnerTab): void {
  activeInnerTab = tab;
  document.querySelectorAll<HTMLButtonElement>('#eng-pane-grammar [data-gr-subtab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.grSubtab === tab);
  });
  const panes: Record<GrammarInnerTab, string> = {
    method: 'eng-gr-pane-method',
    tables: 'eng-gr-pane-tables',
    mistakes: 'eng-gr-pane-mistakes',
    examples: 'eng-gr-pane-examples',
    drill: 'eng-gr-pane-drill',
  };
  (Object.keys(panes) as GrammarInnerTab[]).forEach((k) => {
    const el = document.getElementById(panes[k]);
    if (el) el.style.display = k === tab ? 'flex' : 'none';
  });
}

function bindSpeakAndShadowButtons(root: HTMLElement): void {
  root.querySelectorAll<HTMLButtonElement>('[data-gr-speak]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const txt = btn.dataset.grSpeak || '';
      const isSlow = btn.dataset.grSlow === '1';
      if (txt) void speakEnglishInstant(txt, isSlow, 'us');
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-gr-shadow-en]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const en = btn.dataset.grShadowEn || '';
      const vi = btn.dataset.grShadowVi || '';
      if (en && depsRef.onPracticeSpeaking) {
        depsRef.onPracticeSpeaking(en, vi);
      }
    });
  });
}

function buildAudioGhostActions(exampleEn: string, exampleVi: string): string {
  return `
    <div class="eng-gr-ghost-actions">
      <button class="eng-ghost-btn" type="button" data-gr-speak="${esc(exampleEn)}" title="Nghe phát âm chuẩn">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
        <span>Nghe</span>
      </button>
      <button class="eng-ghost-btn" type="button" data-gr-speak="${esc(exampleEn)}" data-gr-slow="1" title="Nghe chậm 0.7x">0.7x</button>
      <button class="eng-ghost-btn is-mic" type="button" data-gr-shadow-en="${esc(exampleEn)}" data-gr-shadow-vi="${esc(exampleVi)}" title="Luyện nói câu này với Micro">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path></svg>
        <span>Nói</span>
      </button>
    </div>
  `;
}

function selectLessonById(lid: string, resetSubtab = false): void {
  if (!lid) return;
  activeLessonId = lid;
  revealedRecallIndices.clear();
  examplesSearchQuery = '';
  examplesRevealedSet.clear();
  activeExWordLookup = null;
  aiDrawerVisible = aiCacheByLesson.has(lid);
  if (resetSubtab) activeInnerTab = 'method';
  renderAll();
  const scrollWrap = document.querySelector('#eng-gr-detail .eng-gr-stage-scroll');
  if (scrollWrap) scrollWrap.scrollTop = 0;
}

function renderClickableGrammarSentence(sentence: string, exIdx: number, lessonId: string): string {
  const tokenRe = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
  let out = '';
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  const selWord =
    activeExWordLookup &&
    activeExWordLookup.lessonId === lessonId &&
    activeExWordLookup.exIdx === exIdx
      ? activeExWordLookup.word.toLowerCase()
      : '';
  while ((m = tokenRe.exec(sentence)) !== null) {
    if (m.index > lastIdx) out += esc(sentence.slice(lastIdx, m.index));
    const tok = m[0];
    const clean = tok.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
    const isSel = !!selWord && clean.toLowerCase() === selWord;
    out += `<button type="button" class="eng-dlg-word-btn${isSel ? ' is-selected' : ''}" data-gr-ex-word="${esc(clean)}" data-gr-ex-idx="${exIdx}" title="Nhấn để dịch nhanh 0ms và nghe từ này">${esc(tok)}</button>`;
    lastIdx = m.index + tok.length;
  }
  if (lastIdx < sentence.length) out += esc(sentence.slice(lastIdx));
  return out;
}

interface GrammarExampleItem {
  tag: string;
  en: string;
  vi: string;
  source: 'curated' | 'bank';
}

function collectExamplesForLesson(lesson: GrammarLessonItem): {
  items: GrammarExampleItem[];
  curatedTotal: number;
  bankLimit: number;
  bankLoadedCount: number;
} {
  const seenEn = new Set<string>();
  const curated: GrammarExampleItem[] = [];
  const addCurated = (tag: string, en: string, vi: string) => {
    const cleanEn = (en || '').trim();
    if (!cleanEn) return;
    const key = cleanEn.toLowerCase();
    if (seenEn.has(key)) return;
    seenEn.add(key);
    curated.push({ tag, en: cleanEn, vi: (vi || '').trim(), source: 'curated' });
  };

  for (const f of lesson.coreFormulas) {
    addCurated(`Công thức: ${f.label}`, f.exampleEn, f.exampleVi);
  }
  const pair = comparisons.get(lesson.id);
  if (pair) for (const side of [pair.left,pair.right]) addCurated('Đối chiếu · '+side.focus,side.en,side.vi);
  for (const r of lesson.usageRules) {
    addCurated('Quy tắc chuẩn', r.exampleEn, r.exampleVi);
  }
  for (const m of lesson.commonMistakes) {
    addCurated('Câu chuẩn tránh sai', m.right, m.reason);
  }
  if(models.has(lesson.id)){
    for(const sample of samples(lesson))addCurated(sample.structure,sample.en,sample.vi);
  }else if (lesson.category === 'tenses') {
    const allowedGroup =
      lesson.id === 'gr-tenses-present'
        ? 'present'
        : lesson.id === 'gr-tenses-past'
        ? 'past'
        : lesson.id === 'gr-tenses-future'
        ? 'future'
        : 'all';
    const tenseNodes =
      allowedGroup === 'all'
        ? TWELVE_TENSE_NODES
        : TWELVE_TENSE_NODES.filter((n) => n.group === allowedGroup);
    for (const n of tenseNodes) {
      addCurated(`Trục ${n.shortName}`, n.exampleEn, n.exampleVi);
    }
  }

  const q = examplesSearchQuery.trim().toLowerCase();
  const filteredCurated = q
    ? curated.filter(
        (c) =>
          c.en.toLowerCase().includes(q) ||
          c.vi.toLowerCase().includes(q) ||
          c.tag.toLowerCase().includes(q)
      )
    : curated;

  const bankLimit = examplesBankLimitByLesson.get(lesson.id) ?? 15;
  const mined = models.has(lesson.id)?[]:mineGrammarExamplesFromBank({
    signalWords: lesson.signalWords,
    category: lesson.category,
    lessonId: lesson.id,
    searchFilter: examplesSearchQuery,
    limit: bankLimit,
    excludeEnLower: seenEn,
  });

  const bankItems: GrammarExampleItem[] = mined.map((m) => ({
    tag: `Kho 19K • "${m.matchedCue}"`,
    en: m.en,
    vi: m.vi,
    source: 'bank',
  }));

  return {
    items: [...filteredCurated, ...bankItems],
    curatedTotal: curated.length,
    bankLimit,
    bankLoadedCount: models.has(lesson.id)?0:getExamplesBankCount(),
  };
}

function navigateRelativeLesson(delta: number): void {
  const filtered = getFilteredLessons();
  if (filtered.length === 0) return;
  const idx = filtered.findIndex((l) => l.id === activeLessonId);
  const nextIdx = idx === -1 ? 0 : (idx + delta + filtered.length) % filtered.length;
  selectLessonById(filtered[nextIdx].id, false);
}

function initSentenceBuilderFor(item: SentenceBuilderItem): void {
  if (activeSbId === item.id && sbShuffledPool.length > 0) return;
  activeSbId = item.id;
  sbPickedIndices = [];
  sbCheckedState = 'idle';
  const indexed = item.targetTokens.map((text, idx) => ({ idx, text }));
  // Deterministic non-trivial shuffle so it never starts already solved
  sbShuffledPool = [...indexed].sort((a, b) => {
    const ha = ((a.idx + 3) * 37 + a.text.length * 13) % 29;
    const hb = ((b.idx + 3) * 37 + b.text.length * 13) % 29;
    return ha - hb;
  });
  if (sbShuffledPool.every((t, i) => t.idx === i) && sbShuffledPool.length > 1) {
    const first = sbShuffledPool.shift()!;
    sbShuffledPool.push(first);
  }
}

function buildInteractiveWidgetHtml(lesson: GrammarLessonItem): string {
  // 1. 12-Tense Interactive SVG Timeline + Dual-Track Tense Contrast Lab
  if (lesson.category === 'tenses') {
    const modeToggle = `
      <div class="eng-tl-mode-row">
        <span class="eng-gr-sec-title" style="margin:0;">TRỤC THỜI GIAN 12 THÌ &amp; SO SÁNH CẶP THÌ HAY NHẦM</span>
        <div style="display:flex; gap:4px;">
          <button class="btn-mini-action${tenseWidgetMode === 'single' ? ' active' : ''}" type="button" data-gr-tl-mode="single">Xem 1 Thì</button>
          <button class="btn-mini-action${tenseWidgetMode === 'contrast' ? ' active' : ''}" type="button" data-gr-tl-mode="contrast">So Sánh 2 Thì</button>
        </div>
      </div>
    `;

    if (tenseWidgetMode === 'contrast') {
      const pair =
        TENSE_CONTRAST_PAIRS.find((p) => p.id === activeContrastPairId) || TENSE_CONTRAST_PAIRS[0];
      activeContrastPairId = pair.id;
      const pairPills = TENSE_CONTRAST_PAIRS.map(
        (p) =>
          `<button class="eng-tl-pill grp-future${p.id === pair.id ? ' active' : ''}" type="button" data-gr-contrast="${p.id}">${esc(p.title)}</button>`
      ).join('');
      return `
        <div class="eng-gr-section eng-gr-widget-card">
          ${modeToggle}
          <div class="eng-tl-pills">${pairPills}</div>
          <div class="eng-tl-stage">${renderTenseContrastSvg(pair)}</div>
          <div class="eng-contrast-grid">
            <div class="eng-contrast-card tone-a">
              <div class="eng-contrast-lbl">${esc(pair.leftLabel)}</div>
              <div class="eng-gr-formula-ex-en">${esc(pair.leftExample)}</div>
            </div>
            <div class="eng-contrast-card tone-b">
              <div class="eng-contrast-lbl">${esc(pair.rightLabel)}</div>
              <div class="eng-gr-formula-ex-en">${esc(pair.rightExample)}</div>
            </div>
          </div>
          <div class="eng-tl-nuance" style="margin-top:6px;"><strong>Điểm khác biệt cốt lõi:</strong> ${esc(pair.keyDiffVi)}</div>
        </div>
      `;
    }

    const allowedGroup =
      lesson.id === 'gr-tenses-present'
        ? 'present'
        : lesson.id === 'gr-tenses-past'
        ? 'past'
        : lesson.id === 'gr-tenses-future'
        ? 'future'
        : 'all';
    const nodes =
      allowedGroup === 'all'
        ? TWELVE_TENSE_NODES
        : TWELVE_TENSE_NODES.filter((n) => n.group === allowedGroup);
    let active: TenseNodeSpec = nodes.find((n) => n.id === activeTimelineTenseId) || nodes[0];
    if (!active) active = TWELVE_TENSE_NODES[0];
    activeTimelineTenseId = active.id;

    const pills = nodes
      .map(
        (n) =>
          `<button class="eng-tl-pill grp-${n.group}${n.id === active.id ? ' active' : ''}" type="button" data-gr-tl="${n.id}">${esc(n.shortName)}</button>`
      )
      .join('');

    return `
      <div class="eng-gr-section eng-gr-widget-card">
        ${modeToggle}
        <div class="eng-tl-pills">${pills}</div>
        <div class="eng-tl-stage">${renderTenseTimelineSvg(active)}</div>
        <div class="eng-tl-info">
          <div class="eng-tl-info-top">
            <strong>${esc(active.shortName)} (${esc(active.nameVi)})</strong>
            <div class="eng-tl-formula-visual">${renderVisualFormulaHtml(active.formula, { mode: formulaDisplayMode, showViLabels: false, inlineMini: true })}</div>
          </div>
          <div class="eng-tl-nuance">${esc(active.nuance)}</div>
          <div class="eng-tl-ex-row">
            <div>
              <div class="eng-gr-formula-ex-en">${esc(active.exampleEn)}</div>
              <div class="eng-gr-formula-ex-vi">${esc(active.exampleVi)}</div>
            </div>
            <div style="display:flex; gap:5px; flex-shrink:0;">
              <button class="btn-mini-action eng-gr-speak-btn" type="button" data-gr-speak="${esc(active.exampleEn)}">Nghe</button>
              <button class="btn-mini-action eng-gr-shadow-btn" type="button" data-gr-shadow-en="${esc(active.exampleEn)}" data-gr-shadow-vi="${esc(active.exampleVi)}">Luyện Nói</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // 2. Interactive 44-Sound IPA Soundboard
  if (lesson.id === 'gr-ipa-pronunciation') {
    const activePhoneme =
      IPA_44_PHONEMES.find((p) => p.sym === activeIpaSym) || IPA_44_PHONEMES[0];
    const renderGroup = (title: string, items: typeof IPA_44_PHONEMES, cls: string) => `
      <div class="eng-ipa-group">
        <div class="eng-ipa-group-lbl">${title} (${items.length})</div>
        <div class="eng-ipa-grid">
          ${items
            .map(
              (p) => `
              <button class="eng-ipa-btn ${cls}${p.sym === activePhoneme.sym ? ' active' : ''}" type="button" data-gr-ipa="${esc(p.sym)}" title="${esc(p.sampleWord)} — ${esc(p.pairContrast)}">
                <span class="eng-ipa-sym">/${esc(p.sym)}/</span>
                <span class="eng-ipa-word">${esc(p.sampleWord)}</span>
              </button>
            `
            )
            .join('')}
        </div>
      </div>
    `;

    const monos = IPA_44_PHONEMES.filter((p) => p.group === 'monophthong');
    const diphs = IPA_44_PHONEMES.filter((p) => p.group === 'diphthong');
    const unv = IPA_44_PHONEMES.filter((p) => p.group === 'consonant_unvoiced');
    const voi = IPA_44_PHONEMES.filter((p) => p.group === 'consonant_voiced');

    return `
      <div class="eng-gr-section eng-gr-widget-card">
        <div class="eng-gr-sec-title">BẢNG PHIÊN ÂM IPA 44 ÂM TƯƠNG TÁC (BẤM ĐỂ NGHE MẪU)</div>
        <div class="eng-ipa-inspector">
          <div class="eng-ipa-ins-left">
            <span class="eng-ipa-big-sym">/${esc(activePhoneme.sym)}/</span>
            <div>
              <div class="eng-ipa-ins-pair"><strong>Cặp tối thiểu:</strong> ${esc(activePhoneme.pairContrast)}</div>
            </div>
          </div>
          <div style="display:flex; gap:5px; flex-shrink:0;">
            <button class="btn-mini-action eng-btn-accent" type="button" data-gr-speak="${esc(activePhoneme.speakText)}">Đọc 3 Từ Mẫu</button>
            <button class="btn-mini-action eng-gr-shadow-btn" type="button" data-gr-shadow-en="${esc(activePhoneme.speakText)}" data-gr-shadow-vi="/${esc(activePhoneme.sym)}/ — ${esc(activePhoneme.pairContrast)}">Luyện Nói</button>
          </div>
        </div>
        ${renderGroup('Nguyên âm đơn (Monophthongs)', monos, 'ipa-mono')}
        ${renderGroup('Nguyên âm đôi (Diphthongs)', diphs, 'ipa-diph')}
        ${renderGroup('Phụ âm Vô thanh (Không rung cổ họng)', unv, 'ipa-unv')}
        ${renderGroup('Phụ âm Hữu thanh (Rung cổ họng)', voi, 'ipa-voi')}
      </div>
    `;
  }

  // 3. Interactive Grammar Decision Flow (Articles, AT/ON/IN, Conditionals, V-ing vs To-V)
  const tree = GRAMMAR_DECISION_TREES.find((t) => t.lessonIds.includes(lesson.id));
  if (tree) {
    const curNodeId = decisionNodeByTree[tree.id] || tree.rootId;
    const node = tree.nodes[curNodeId] || tree.nodes[tree.rootId];
    if (node.resultBadge) {
      return `
        <div class="eng-gr-section eng-gr-widget-card eng-dt-card">
          <div class="eng-tl-mode-row">
            <span class="eng-gr-sec-title" style="margin:0;">${esc(tree.title.toUpperCase())}</span>
            <button class="btn-mini-action" type="button" data-gr-dt-reset="${tree.id}">Thử Lại Từ Đầu</button>
          </div>
          <div class="eng-dt-result">
            <div class="eng-dt-badge">${esc(node.resultBadge)}</div>
            <div class="eng-dt-detail">${esc(node.resultDetail || '')}</div>
            ${
              node.resultExample
                ? `<div class="eng-tl-ex-row" style="margin-top:6px;">
                    <div class="eng-gr-formula-ex-en">${esc(node.resultExample)}</div>
                    <button class="btn-mini-action eng-gr-speak-btn" type="button" data-gr-speak="${esc(node.resultExample)}">Nghe</button>
                  </div>`
                : ''
            }
          </div>
        </div>
      `;
    }
    return `
      <div class="eng-gr-section eng-gr-widget-card eng-dt-card">
        <div class="eng-tl-mode-row">
          <span class="eng-gr-sec-title" style="margin:0;">${esc(tree.title.toUpperCase())}</span>
          ${curNodeId !== tree.rootId ? `<button class="btn-mini-action" type="button" data-gr-dt-reset="${tree.id}">Bắt Đầu Lại</button>` : ''}
        </div>
        <div class="eng-dt-question">${esc(node.question || '')}</div>
        <div class="eng-dt-actions">
          <button class="btn-mini-action eng-btn-green" type="button" data-gr-dt-tree="${tree.id}" data-gr-dt-next="${node.yesNext || ''}">CÓ (YES)</button>
          <button class="btn-mini-action" type="button" data-gr-dt-tree="${tree.id}" data-gr-dt-next="${node.noNext || ''}">KHÔNG (NO)</button>
        </div>
      </div>
    `;
  }

  return '';
}

function renderSidebar(filtered: GrammarLessonItem[]): void {
  const listEl = document.getElementById('eng-gr-list');
  if (!listEl) return;

  const q = searchQuery.trim().toLowerCase();
  let formulaHitsHtml = '';
  if (q.length >= 2) {
    const formulaHits: Array<{ lesson: GrammarLessonItem; label: string; structure: string }> = [];
    for (const lsn of ENGLISH_GRAMMAR_LESSONS) {
      for (const f of lsn.coreFormulas) {
        if (`${f.label} ${f.structure} ${f.exampleEn} ${f.note || ''}`.toLowerCase().includes(q)) {
          formulaHits.push({ lesson: lsn, label: f.label, structure: f.structure });
          if (formulaHits.length >= 10) break;
        }
      }
      if (formulaHits.length >= 10) break;
    }
    if (formulaHits.length > 0) {
      formulaHitsHtml = `
        <div class="eng-gr-formula-search-head">CẤU TRÚC KHỚP TRỰC TIẾP (${formulaHits.length})</div>
        ${formulaHits
          .map(
            (h) => `
          <button class="eng-gr-lesson-btn eng-gr-formula-hit" type="button" data-gr-jump="${h.lesson.id}">
            <div class="eng-gr-lesson-meta">
              <span class="eng-gr-order">Bài ${h.lesson.order} • ${esc(stage(h.lesson))}</span>
              <span class="eng-gr-done-pill">Mở CT</span>
            </div>
            <div class="eng-gr-lesson-name">${esc(h.label)}</div>
            <div class="eng-gr-hit-struct">${esc(h.structure)}</div>
          </button>
        `
          )
          .join('')}
        ${filtered.length > 0 ? `<div class="eng-gr-formula-search-head">CHUYÊN ĐỀ KHỚP (${filtered.length})</div>` : ''}
      `;
    }
  }

  if (filtered.length === 0 && !formulaHitsHtml) {
    listEl.innerHTML = `<div class="eng-gr-empty">Không có chuyên đề hay cấu trúc ngữ pháp nào khớp từ khóa.</div>`;
    return;
  }

  listEl.innerHTML =
    formulaHitsHtml +
    filtered
      .map((item) => {
        const act = item.id === activeLessonId ? ' active' : '';
        const isDone = completedLessonIds.has(item.id);
        const doneTag = isDone ? `<span class="eng-gr-done-pill">Xong</span>` : '';
        return `
          <button class="eng-gr-lesson-btn${act}${isDone ? ' is-done' : ''}" type="button" data-gr-lesson="${item.id}">
            <div class="eng-gr-lesson-meta">
              <span class="eng-gr-order">Bài ${item.order}</span>
              <span style="display:inline-flex; gap:4px; align-items:center;">
                ${doneTag}
                <span class="eng-gr-lvl lvl-${item.level.toLowerCase()}">${esc(stage(item))}</span>
              </span>
            </div>
            <div class="eng-gr-lesson-name">${esc(item.title)}</div>
          </button>
        `;
      })
      .join('');

    listEl.querySelectorAll<HTMLButtonElement>('[data-gr-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lid = btn.dataset.grJump || '';
        if (!lid) return;
        activeCategory = 'all';
        activeLevel = 'all';
        onlyUncompleted = false;
        selectLessonById(lid, true);
      });
    });

    listEl.querySelectorAll<HTMLButtonElement>('[data-gr-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lid = btn.dataset.grLesson || '';
        if (!lid) return;
        selectLessonById(lid, false);
      });
    });
}

function renderRoadmapsView(): void {
  const host = document.getElementById('eng-gr-roadmaps-view');
  if (!host) return;
  const track = GRAMMAR_ROADMAP_TRACKS[activeRoadmapTrack] || GRAMMAR_ROADMAP_TRACKS.foundation;
  const doneCount = track.milestoneIds.filter((id) => completedLessonIds.has(id)).length;
  const pct = Math.round((doneCount / Math.max(1, track.milestoneIds.length)) * 100);
  const nextId = track.milestoneIds.find((id) => !completedLessonIds.has(id)) || track.milestoneIds[0];

  const trackBtns = (Object.keys(GRAMMAR_ROADMAP_TRACKS) as GrammarRoadmapTrackId[])
    .map((tid) => {
      const sp = GRAMMAR_ROADMAP_TRACKS[tid];
      return `<button class="eng-gr-rm-track-btn${tid === track.id ? ' active' : ''}" type="button" data-gr-rm-track="${tid}">${esc(sp.label)}</button>`;
    })
    .join('');

  const itemsHtml = track.milestoneIds
    .map((lid, idx) => {
      const lsn = ENGLISH_GRAMMAR_LESSONS.find((x) => x.id === lid);
      if (!lsn) return '';
      const isDone = completedLessonIds.has(lid);
      return `
        <div class="eng-gr-rm-row${isDone ? ' done' : ''}">
          <span class="eng-gr-step-idx">${idx + 1}</span>
          <div style="flex:1; min-width:0;">
            <div style="font-weight:700; font-size:12.5px;">${esc(lsn.title)}</div>
            <div style="font-size:11px; opacity:0.75;">Bài ${lsn.order} • ${esc(stage(lsn))} • ${lsn.coreFormulas.length} công thức • ${lsn.quickDrills.length} bài tập</div>
          </div>
          <button class="btn-mini-action${isDone ? ' eng-gr-mark-btn active' : ''}" type="button" data-gr-rm-toggle="${lid}">${isDone ? 'Đã Xong' : 'Đánh Dấu'}</button>
          <button class="btn-mini-action eng-btn-accent" type="button" data-gr-rm-open="${lid}">Học Ngay</button>
        </div>
      `;
    })
    .join('');

  host.innerHTML = `
    <div class="eng-gr-widget-card" style="width:100%;">
      <div class="eng-gr-rm-track-bar">${trackBtns}</div>
      <div class="eng-tl-mode-row" style="margin-top:8px;">
        <div>
          <div style="font-weight:800; font-size:13.5px;">${esc(track.headline)}</div>
          <div style="font-size:11.5px; opacity:0.78;">${esc(track.targetBadge)} • Hoàn thành <strong>${doneCount}/${track.milestoneIds.length}</strong> (${pct}%)</div>
        </div>
        <button class="btn-mini-action eng-btn-accent" type="button" data-gr-rm-open="${nextId}">Học Cột Mốc Tiếp Theo</button>
      </div>
      <div class="eng-gr-rm-progress"><div class="eng-gr-rm-fill" style="width:${pct}%"></div></div>
      <div class="eng-gr-rm-list">${itemsHtml}</div>
    </div>
  `;

  host.querySelectorAll<HTMLButtonElement>('[data-gr-rm-track]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.grRmTrack as GrammarRoadmapTrackId | undefined;
      if (tid && GRAMMAR_ROADMAP_TRACKS[tid]) {
        activeRoadmapTrack = tid;
        renderRoadmapsView();
      }
    });
  });
  host.querySelectorAll<HTMLButtonElement>('[data-gr-rm-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.dataset.grRmToggle || '';
      if (!lid) return;
      if (completedLessonIds.has(lid)) completedLessonIds.delete(lid);
      else completedLessonIds.add(lid);
      saveGrammarProgress();
      updateStatsBadge();
      renderRoadmapsView();
    });
  });
  host.querySelectorAll<HTMLButtonElement>('[data-gr-rm-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.dataset.grRmOpen || '';
      if (!lid) return;
      activeViewMode = 'lessons';
      activeCategory = 'all';
      activeLevel = 'all';
      searchQuery = '';
      const inp = document.getElementById('eng-gr-search') as HTMLInputElement | null;
      if (inp) inp.value = '';
      activeLessonId = lid;
      renderAll();
    });
  });
}

function renderDiagnosticsView(): void {
  const host = document.getElementById('eng-gr-diagnostics-view');
  if (!host) return;

  const catStats = GRAMMAR_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => {
    const catLessons = ENGLISH_GRAMMAR_LESSONS.filter((l) => l.category === cat.id);
    let totalQ = 0;
    let answered = 0;
    let correct = 0;
    let doneLessons = 0;
    for (const l of catLessons) {
      if (completedLessonIds.has(l.id)) doneLessons++;
      l.quickDrills.forEach((q, idx) => {
        totalQ++;
        const pick = drillAnswers[`${l.id}:${idx}`];
        if (pick !== undefined) {
          answered++;
          if (pick === q.answerIndex) correct++;
        }
      });
    }
    const acc = answered > 0 ? Math.round((correct / answered) * 100) : null;
    return { cat, lessonsCount: catLessons.length, doneLessons, totalQ, answered, correct, acc };
  });

  const sorted = [...catStats].sort((a, b) => {
    const sa = a.acc === null ? 55 : a.acc;
    const sb = b.acc === null ? 55 : b.acc;
    return sa - sb;
  });

  const rowsHtml = sorted
    .map((s) => {
      const statusCls =
        s.acc === null ? 'is-untested' : s.acc < 70 ? 'is-weak' : s.acc < 90 ? 'is-mid' : 'is-strong';
      const accLabel =
        s.acc === null ? 'Chưa kiểm tra' : `${s.acc}% (${s.correct}/${s.answered} đúng)`;
      return `
        <div class="eng-gr-diag-row ${statusCls}">
          <div style="flex:1; min-width:0;">
            <div style="font-weight:700; font-size:12.5px;">${esc(s.cat.label)}</div>
            <div style="font-size:11px; opacity:0.78;">Hoàn thành ${s.doneLessons}/${s.lessonsCount} bài • Đã làm ${s.answered}/${s.totalQ} câu • <strong>${accLabel}</strong></div>
            <div class="eng-gr-rm-progress" style="margin-top:4px; height:5px;"><div class="eng-gr-rm-fill" style="width:${s.acc ?? 0}%"></div></div>
          </div>
          <button class="btn-mini-action eng-btn-accent" type="button" data-gr-diag-cat="${s.cat.id}">Ôn Nhóm Này</button>
        </div>
      `;
    })
    .join('');

  host.innerHTML = `
    <div class="eng-gr-widget-card" style="width:100%;">
      <div class="eng-gr-sec-title">CHẨN ĐOÁN ĐIỂM YẾU THEO 12 CHUYÊN MỤC NGỮ PHÁP (ƯU TIÊN NHÓM CẦN ÔN LÊN TRÊN)</div>
      <div class="eng-gr-rm-list">${rowsHtml}</div>
    </div>
  `;

  host.querySelectorAll<HTMLButtonElement>('[data-gr-diag-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = (btn.dataset.grDiagCat as GrammarCategoryId) || 'all';
      activeViewMode = 'lessons';
      activeCategory = cid;
      activeLevel = 'all';
      renderAll();
    });
  });
}

function renderDetail(lesson: GrammarLessonItem | null): void {
  const stageScrollEl = document.querySelector<HTMLElement>('#eng-gr-detail .eng-gr-stage-scroll');
  const prevStageScrollTop = stageScrollEl ? stageScrollEl.scrollTop : 0;
  const titleEl = document.getElementById('eng-gr-detail-title');
  const subEl = document.getElementById('eng-gr-detail-sub');
  const refEl = document.getElementById('eng-gr-detail-ref');
  const lvlEl = document.getElementById('eng-gr-detail-lvl');
  const markBtn = document.getElementById('btn-eng-gr-mark-done') as HTMLButtonElement | null;
  const aiHeaderBtn = document.getElementById('btn-eng-gr-ai-header') as HTMLButtonElement | null;
  const aiDrawer = document.getElementById('eng-gr-ai-drawer') as HTMLElement | null;
  const methodPane = document.getElementById('eng-gr-pane-method');
  const tablesPane = document.getElementById('eng-gr-pane-tables');
  const mistakesPane = document.getElementById('eng-gr-pane-mistakes');
  const examplesPane = document.getElementById('eng-gr-pane-examples');
  const drillPane = document.getElementById('eng-gr-pane-drill');

  if (!lesson) {
    if (titleEl) titleEl.textContent = 'Không tìm thấy chuyên đề';
    if (subEl) subEl.textContent = 'Hãy xóa từ khóa tìm kiếm hoặc chọn lại mục Tất Cả.';
    if (refEl) refEl.textContent = '';
    if (lvlEl) lvlEl.textContent = '';
    if (markBtn) markBtn.style.display = 'none';
    if (aiHeaderBtn) aiHeaderBtn.style.display = 'none';
    if (aiDrawer) aiDrawer.style.display = 'none';
    if (methodPane) methodPane.innerHTML = '';
    if (tablesPane) tablesPane.innerHTML = '';
    if (mistakesPane) mistakesPane.innerHTML = '';
    if (examplesPane) examplesPane.innerHTML = '';
    if (drillPane) drillPane.innerHTML = '';
    return;
  }

  if (titleEl) titleEl.textContent = `${String(lesson.order).padStart(2, '0')}. ${lesson.title}`;
  if (subEl) subEl.textContent = lesson.subtitle;
  if (refEl) refEl.textContent = lesson.textbookRef;
  if (lvlEl) {
    lvlEl.textContent = stage(lesson);
    lvlEl.className = `eng-gr-lvl lvl-${lesson.level.toLowerCase()}`;
  }
  if (markBtn) {
    const isDone = completedLessonIds.has(lesson.id);
    markBtn.style.display = '';
    markBtn.classList.toggle('active', isDone);
    markBtn.textContent = isDone ? 'Đã Hiểu' : 'Đánh Dấu Hiểu';
  }
  if (aiHeaderBtn) {
    aiHeaderBtn.style.display = depsRef.onAskAi ? '' : 'none';
    aiHeaderBtn.classList.toggle('active', aiDrawerVisible);
  }
  if (aiDrawer) {
    const cachedAi = aiCacheByLesson.get(lesson.id);
    if (aiDrawerVisible && (cachedAi || aiLoadingLessonId === lesson.id)) {
      aiDrawer.style.display = 'block';
      aiDrawer.textContent =
        aiLoadingLessonId === lesson.id
          ? '[AI] Đang tổng hợp mẹo ghi nhớ ngắn gọn & 2 ví dụ thực tế cho bài này...'
          : cachedAi || '';
    } else {
      aiDrawer.style.display = 'none';
    }
  }

  // Update live counts on the 5-step mastery tabs
  let drillCorrect = 0;
  lesson.quickDrills.forEach((q, idx) => {
    if (drillAnswers[`${lesson.id}:${idx}`] === q.answerIndex) drillCorrect++;
  });
  const exBundle = collectExamplesForLesson(lesson);
  const tabLabels: Record<GrammarInnerTab, string> = {
    method: `1. Cốt Lõi (${lesson.coreFormulas.length})`,
    tables: `2. Quy Tắc & Bảng`,
    mistakes: `3. Bẫy Sai (${lesson.commonMistakes.length})`,
    examples: `4. Ví Dụ (${exBundle.items.length})`,
    drill: `5. Luyện Tập (${drillCorrect}/${lesson.quickDrills.length})`,
  };
  document.querySelectorAll<HTMLButtonElement>('#eng-pane-grammar [data-gr-subtab]').forEach((btn) => {
    const k = btn.dataset.grSubtab as GrammarInnerTab | undefined;
    if (k && tabLabels[k]) btn.textContent = tabLabels[k];
  });

  // 1. STEP 1: CORE FORMULAS (HERO) + INTERACTIVE LAB + COMPACT METHOD & SIGNAL WORDS
  if (methodPane) {
    const rawWidgetHtml = models.has(lesson.id)?'':buildInteractiveWidgetHtml(lesson);
    const widgetBlockHtml = rawWidgetHtml
      ? `
        <div class="eng-gr-lab-shell">
          <div class="eng-gr-lab-bar">
            <span class="eng-gr-sec-kicker">MÔ PHỎNG TƯƠNG TÁC TRỰC QUAN</span>
            <button class="eng-ghost-btn" type="button" data-gr-toggle-widget="1">${widgetCollapsed ? 'Mở Mô Phỏng' : 'Thu Gọn'}</button>
          </div>
          ${widgetCollapsed ? '' : rawWidgetHtml}
        </div>
      `
      : '';

    const formulasHtml = lesson.coreFormulas
      .map((f, fIdx) => {
        const isHidden = recallBlindMode && !revealedRecallIndices.has(fIdx);
        const structHtml = renderVisualFormulaHtml(f.structure, {
          mode: formulaDisplayMode,
          showViLabels: formulaShowViLabels,
        });
        return `
          <div class="eng-gr-formula-card eng-gr-clean-card ${isHidden ? 'is-recall-veiled' : ''}" data-gr-recall-idx="${fIdx}">
            <div class="eng-gr-formula-top">
              <span class="eng-gr-formula-label">${esc(f.label)}</span>
              ${buildAudioGhostActions(f.exampleEn, f.exampleVi)}
            </div>
            <div class="eng-gr-formula-struct-box">${structHtml}</div>
            <div class="eng-gr-formula-ex-box">
              <div class="eng-gr-formula-ex-en">${esc(f.exampleEn)}</div>
              ${
                isHidden
                  ? `<div class="eng-gr-recall-mask">Nhấn vào thẻ để tự kiểm tra nghĩa Tiếng Việt &amp; ghi chú</div>`
                  : `<div class="eng-gr-formula-ex-vi">${esc(f.exampleVi)}</div>
                     ${f.note ? `<div class="eng-gr-formula-note">${esc(f.note)}</div>` : ''}`
              }
            </div>
          </div>
        `;
      })
      .join('');

    const glossaryAvailable = buildLessonSymbolGlossaryHtml(
      lesson.coreFormulas.map((f) => f.structure)
    );
    const glossaryHtml = formulaGlossaryOpen ? glossaryAvailable : '';

    const methodHtml = lesson.studyMethod
      .map(
        (m, i) => `
          <li class="eng-gr-method-step">
            <span class="eng-gr-step-idx">${i + 1}</span>
            <span>${esc(m)}</span>
          </li>
        `
      )
      .join('');

    const signalsHtml = lesson.signalWords
      .map((s) => {
        const speakClean = s.replace(/\([^)]*\)/g, '').split('/')[0].trim();
        const isAscii = /[a-zA-Z]{2,}/.test(speakClean);
        return isAscii
          ? `<button type="button" class="eng-gr-signal-chip is-speakable" data-gr-speak="${esc(speakClean)}" title="Nhấn để nghe phát âm từ khóa">${esc(s)}</button>`
          : `<span class="eng-gr-signal-chip">${esc(s)}</span>`;
      })
      .join('');

    const pair = comparisons.get(lesson.id);
    const compareBlock=pair ? `
      <section class="ec-focus">
        <div class="ec-focus-title">So sánh trong ngữ cảnh</div>
        <div class="ec-focus-grid">${[pair.left,pair.right].map(side=>{
          const at=side.en.indexOf(side.focus);
          return '<article><strong lang="en">'+esc(side.en.slice(0,at))+'<mark>'+esc(side.focus)+'</mark>'+
            esc(side.en.slice(at+side.focus.length))+'</strong><p>'+esc(side.vi)+'</p>'+
            buildAudioGhostActions(side.en,side.vi)+'</article>';
        }).join('')}</div>
        <p>${esc(pair.why)}</p>
        <details><summary>Ngoại lệ và lỗi dễ nhầm</summary><p>${esc(pair.exception)}</p>
          ${lesson.commonMistakes.slice(0,1).map(m=>'<div class="ec-fix"><del>'+esc(m.wrong)+'</del><b>'+esc(m.right)+'</b><span>'+esc(m.reason)+'</span></div>').join('')}
        </details>
      </section>` : '';
    methodPane.innerHTML = `
      ${compareBlock}
      ${widgetBlockHtml}
      <div class="eng-gr-section">
        <div class="eng-gr-sec-head-row">
          <span class="eng-gr-sec-kicker">CÔNG THỨC &amp; CẤU TRÚC CỐT LÕI (${lesson.coreFormulas.length})</span>
          <div class="eng-gr-formula-toolbar">
            <button class="eng-ghost-btn ${formulaDisplayMode === 'blocks' ? 'active' : ''}" type="button" id="btn-eng-gr-formula-mode" title="Chuyển giữa dạng cấu trúc tách ô và dạng dòng rút gọn">
              <span>${formulaDisplayMode === 'blocks' ? 'Tách Ô' : 'Dạng Dòng'}</span>
            </button>
            ${
              formulaDisplayMode === 'blocks'
                ? `<button class="eng-ghost-btn ${formulaShowViLabels ? 'active' : ''}" type="button" id="btn-eng-gr-formula-vi" title="Bật/tắt chú thích tiếng Việt nhỏ ngay dưới mỗi thành phần">
                    <span>${formulaShowViLabels ? 'Chú Thích: Bật' : 'Chú Thích: Ẩn'}</span>
                  </button>`
                : ''
            }
            ${
              glossaryAvailable
                ? `<button class="eng-ghost-btn ${formulaGlossaryOpen ? 'active' : ''}" type="button" id="btn-eng-gr-formula-gloss" title="Xem bảng giải nghĩa nhanh các ký hiệu viết tắt trong bài">
                    <span>Ký Hiệu</span>
                  </button>`
                : ''
            }
            <button class="eng-ghost-btn ${recallBlindMode ? 'active' : ''}" type="button" id="btn-eng-gr-recall" title="Ẩn nghĩa Tiếng Việt &amp; ghi chú để luyện tự nhớ chủ động">
              <span>${recallBlindMode ? 'Tự Nhớ: Bật' : 'Tự Nhớ'}</span>
            </button>
          </div>
        </div>
        ${glossaryHtml}
        <div class="eng-gr-formula-list">${formulasHtml}</div>
      </div>
      <div class="eng-gr-two-col">
        <div class="eng-gr-section eng-gr-synth-box">
          <div class="eng-gr-sec-kicker">3 BƯỚC HỌC NHANH</div>
          <ol class="eng-gr-method-list">${methodHtml}</ol>
        </div>
        <div class="eng-gr-section eng-gr-synth-box">
          <div class="eng-gr-sec-kicker">DẤU HIỆU NHẬN BIẾT (BẤM ĐỂ NGHE)</div>
          <div class="eng-gr-signal-wrap">${signalsHtml}</div>
        </div>
      </div>
    `;
    bindSpeakAndShadowButtons(methodPane);

    methodPane.querySelector('#btn-eng-gr-formula-mode')?.addEventListener('click', () => {
      formulaDisplayMode = formulaDisplayMode === 'blocks' ? 'compact' : 'blocks';
      saveFormulaPrefs();
      renderDetail(lesson);
    });
    methodPane.querySelector('#btn-eng-gr-formula-vi')?.addEventListener('click', () => {
      formulaShowViLabels = !formulaShowViLabels;
      saveFormulaPrefs();
      renderDetail(lesson);
    });
    methodPane.querySelector('#btn-eng-gr-formula-gloss')?.addEventListener('click', () => {
      formulaGlossaryOpen = !formulaGlossaryOpen;
      renderDetail(lesson);
    });
    methodPane.querySelector('#btn-eng-gr-recall')?.addEventListener('click', () => {
      recallBlindMode = !recallBlindMode;
      revealedRecallIndices.clear();
      renderDetail(lesson);
    });
    methodPane.querySelectorAll<HTMLElement>('[data-gr-recall-idx]').forEach((card) => {
      card.addEventListener('click', () => {
        if (!recallBlindMode) return;
        const idx = Number(card.dataset.grRecallIdx);
        if (Number.isNaN(idx)) return;
        if (revealedRecallIndices.has(idx)) revealedRecallIndices.delete(idx);
        else revealedRecallIndices.add(idx);
        renderDetail(lesson);
      });
    });
    methodPane.querySelector('[data-gr-toggle-widget]')?.addEventListener('click', () => {
      widgetCollapsed = !widgetCollapsed;
      renderDetail(lesson);
    });
    methodPane.querySelectorAll<HTMLButtonElement>('[data-gr-tl-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tenseWidgetMode = btn.dataset.grTlMode === 'contrast' ? 'contrast' : 'single';
        renderDetail(lesson);
      });
    });
    methodPane.querySelectorAll<HTMLButtonElement>('[data-gr-contrast]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.grContrast;
        if (cid) {
          activeContrastPairId = cid;
          renderDetail(lesson);
        }
      });
    });
    methodPane.querySelectorAll<HTMLButtonElement>('[data-gr-tl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.grTl;
        if (tid) {
          activeTimelineTenseId = tid;
          renderDetail(lesson);
        }
      });
    });
    methodPane.querySelectorAll<HTMLButtonElement>('[data-gr-ipa]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sym = btn.dataset.grIpa;
        if (!sym) return;
        activeIpaSym = sym;
        const hit = IPA_44_PHONEMES.find((p) => p.sym === sym);
        if (hit) void speakEnglishInstant(hit.speakText, true, 'us');
        renderDetail(lesson);
      });
    });
    methodPane.querySelectorAll<HTMLButtonElement>('[data-gr-dt-next]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.grDtTree || '';
        const nxt = btn.dataset.grDtNext || '';
        if (tid && nxt) {
          decisionNodeByTree[tid] = nxt;
          renderDetail(lesson);
        }
      });
    });
    methodPane.querySelectorAll<HTMLButtonElement>('[data-gr-dt-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.grDtReset || '';
        if (tid) {
          delete decisionNodeByTree[tid];
          renderDetail(lesson);
        }
      });
    });
  }

  // 2. STEP 2: REFERENCE TABLE + CLEAN USAGE RULES
  if (tablesPane) {
    const rulesHtml = lesson.usageRules
      .map(
        (r, rIdx) => `
          <div class="eng-gr-rule-card eng-gr-clean-card">
            <div class="eng-gr-rule-head-row">
              <span class="eng-gr-step-idx">${rIdx + 1}</span>
              <div class="eng-gr-rule-text">${esc(r.rule)}</div>
            </div>
            <div class="eng-gr-rule-ex-row">
              <div class="eng-gr-formula-ex-en">${esc(r.exampleEn)}</div>
              ${buildAudioGhostActions(r.exampleEn, r.exampleVi)}
            </div>
            <div class="eng-gr-formula-ex-vi">${esc(r.exampleVi)}</div>
          </div>
        `
      )
      .join('');

    let tableHtml = '';
    if (lesson.referenceTable) {
      const t = lesson.referenceTable;
      tableHtml = `
        <div class="eng-gr-section">
          <div class="eng-gr-sec-kicker">${esc(t.title.toUpperCase())}</div>
          <div class="eng-gr-table-wrap">
            <table class="eng-gr-table">
              <thead>
                <tr>${t.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${t.rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    tablesPane.innerHTML = `
      ${tableHtml}
      <div class="eng-gr-section">
        <div class="eng-gr-sec-kicker">QUY TẮC SỬ DỤNG TRỌNG TÂM (${lesson.usageRules.length})</div>
        <div class="eng-gr-rules-list">${rulesHtml}</div>
      </div>
    `;
    bindSpeakAndShadowButtons(tablesPane);
  }

  // 3. STEP 3: COMMON MISTAKES (VISUAL DIFF CARDS)
  if (mistakesPane) {
    const mistakesHtml = lesson.commonMistakes
      .map(
        (m) => `
          <div class="eng-gr-mistake-card eng-gr-clean-card">
            <div class="eng-gr-mistake-wrong">
              <span class="eng-gr-tag-wrong">SAI</span>
              <span class="eng-gr-strike">${esc(m.wrong)}</span>
            </div>
            <div class="eng-gr-mistake-right">
              <span class="eng-gr-tag-right">ĐÚNG</span>
              <span class="eng-gr-right-text">${esc(m.right)}</span>
              <div class="eng-gr-ghost-actions" style="margin-left: auto; opacity: 1;">
                <button class="eng-ghost-btn" type="button" data-gr-speak="${esc(m.right)}" title="Nghe câu đúng">Nghe</button>
                <button class="eng-ghost-btn" type="button" data-gr-speak="${esc(m.right)}" data-gr-slow="1" title="Nghe chậm 0.7x">0.7x</button>
              </div>
            </div>
            <div class="eng-gr-mistake-reason">${esc(m.reason)}</div>
          </div>
        `
      )
      .join('');

    mistakesPane.innerHTML = `
      <div class="eng-gr-section">
        <div class="eng-gr-sec-kicker">BẪY HAY MẮC &amp; CÁCH SỬA NGAY (${lesson.commonMistakes.length})</div>
        <div class="eng-gr-mistakes-list">${mistakesHtml}</div>
      </div>
    `;
    bindSpeakAndShadowButtons(mistakesPane);
  }

  // 4. STEP 4: ABUNDANT BILINGUAL EXAMPLES (CURATED + 19,155-SENTENCE OFFLINE BANK + 0MS WORD LOOKUP)
  if (examplesPane) {
    const bankStatText =
      exBundle.bankLoadedCount > 0
        ? `Kho ${exBundle.bankLoadedCount.toLocaleString('en-US')} câu thực tế`
        : models.has(lesson.id)?'Ví dụ theo đúng cấu trúc':'Đang nạp kho 19K câu...';

    const exCardsHtml =
      exBundle.items.length === 0
        ? `<div class="eng-gr-empty">Không có câu ví dụ nào khớp từ khóa "${esc(examplesSearchQuery)}".</div>`
        : exBundle.items
            .map((ex, idx) => {
              const revKey = `${lesson.id}:${idx}`;
              const hideViNow = examplesHideVi && !examplesRevealedSet.has(revKey);
              const lookupHit =
                activeExWordLookup &&
                activeExWordLookup.lessonId === lesson.id &&
                activeExWordLookup.exIdx === idx
                  ? activeExWordLookup
                  : null;
              const lookupCardHtml = lookupHit
                ? `
                  <div class="eng-dlg-word-card eng-gr-ex-wl-card" role="region" aria-label="Tra nhanh từ vựng">
                    <div class="eng-dlg-wl-head">
                      <div class="eng-dlg-wl-title-wrap">
                        <strong class="eng-dlg-wl-word">${esc(lookupHit.word)}</strong>
                        ${lookupHit.phonetic ? `<span class="eng-dlg-wl-ipa">${esc(lookupHit.phonetic)}</span>` : ''}
                        ${lookupHit.pos ? `<span class="eng-dlg-wl-pos">${esc(lookupHit.pos)}</span>` : ''}
                        ${lookupHit.baseWord && lookupHit.baseWord.toLowerCase() !== lookupHit.word.toLowerCase() ? `<span class="eng-dlg-wl-base">Gốc: ${esc(lookupHit.baseWord)}</span>` : ''}
                      </div>
                      <div class="eng-dlg-wl-actions">
                        <button type="button" class="eng-ghost-btn" data-gr-speak="${esc(lookupHit.word)}" title="Nghe phát âm">Nghe</button>
                        <button type="button" class="eng-dlg-wl-close" data-gr-ex-wl-close="1" title="Đóng" aria-label="Đóng">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                        </button>
                      </div>
                    </div>
                    <div class="eng-dlg-wl-meaning">${esc(lookupHit.meaningVi)}</div>
                  </div>
                `
                : '';

              return `
                <div class="eng-gr-ex-card eng-gr-clean-card">
                  <div class="eng-gr-ex-top">
                    <div class="eng-gr-ex-badges">
                      <span class="eng-gr-ex-idx">#${idx + 1}</span>
                      <span class="eng-gr-ex-tag ${ex.source === 'bank' ? 'is-bank' : 'is-curated'}">${esc(ex.tag)}</span>
                    </div>
                    ${buildAudioGhostActions(ex.en, ex.vi)}
                  </div>
                  <div class="eng-gr-ex-en">${renderClickableGrammarSentence(ex.en, idx, lesson.id)}</div>
                  ${lookupCardHtml}
                  ${
                    hideViNow
                      ? `<button type="button" class="eng-gr-ex-vi-mask" data-gr-ex-reveal="${idx}">Nhấn để xem nghĩa Tiếng Việt</button>`
                      : `<div class="eng-gr-ex-vi">${esc(ex.vi)}</div>`
                  }
                </div>
              `;
            })
            .join('');

    const canLoadMore = exBundle.bankLoadedCount > 0 && exBundle.bankLimit < 90;
    examplesPane.innerHTML = `
      <div class="eng-gr-ex-toolbar">
        <input id="eng-gr-ex-search" class="dash-input eng-gr-ex-search" type="text" value="${esc(examplesSearchQuery)}" placeholder="Lọc ví dụ trong bài hoặc tìm cụm từ trong kho 19K câu..." autocomplete="off" />
        <button id="btn-eng-gr-ex-hide-vi" class="eng-ghost-pill ${examplesHideVi ? 'active' : ''}" type="button" title="Ẩn nghĩa Tiếng Việt để tự dịch câu trước khi kiểm tra">${examplesHideVi ? 'Đang ẩn nghĩa Việt' : 'Ẩn nghĩa Việt'}</button>
        <span class="eng-gr-ex-stat-pill">${exBundle.items.length} ví dụ &middot; ${bankStatText}</span>
      </div>
      <div class="eng-gr-ex-tip">Mẹo: Nhấn vào bất kỳ từ Tiếng Anh nào trong câu ví dụ để dịch nhanh 0ms (từ điển 100K từ) &amp; nghe phát âm chuẩn.</div>
      <div class="eng-gr-ex-list">${exCardsHtml}</div>
      ${
        canLoadMore
          ? `<div class="eng-gr-ex-more-wrap">
              <button id="btn-eng-gr-ex-more" class="eng-ghost-pill eng-gr-ex-more-btn" type="button">Tải thêm ví dụ từ kho 19K (+15 câu)</button>
            </div>`
          : ''
      }
    `;

    bindSpeakAndShadowButtons(examplesPane);

    const exSearchInp = examplesPane.querySelector('#eng-gr-ex-search') as HTMLInputElement | null;
    exSearchInp?.addEventListener('input', () => {
      const pos = exSearchInp.selectionStart ?? exSearchInp.value.length;
      examplesSearchQuery = exSearchInp.value;
      activeExWordLookup = null;
      renderDetail(lesson);
      const nextInp = document.getElementById('eng-gr-ex-search') as HTMLInputElement | null;
      if (nextInp) {
        nextInp.focus();
        nextInp.setSelectionRange(pos, pos);
      }
    });

    examplesPane.querySelector('#btn-eng-gr-ex-hide-vi')?.addEventListener('click', () => {
      examplesHideVi = !examplesHideVi;
      examplesRevealedSet.clear();
      renderDetail(lesson);
    });

    examplesPane.querySelectorAll<HTMLButtonElement>('[data-gr-ex-reveal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = btn.dataset.grExReveal;
        if (idx !== undefined) {
          examplesRevealedSet.add(`${lesson.id}:${idx}`);
          renderDetail(lesson);
        }
      });
    });

    examplesPane.querySelectorAll<HTMLButtonElement>('[data-gr-ex-word]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const word = (btn.dataset.grExWord || '').trim();
        const exIdx = Number(btn.dataset.grExIdx);
        if (!word || Number.isNaN(exIdx)) return;

        if (
          activeExWordLookup &&
          activeExWordLookup.lessonId === lesson.id &&
          activeExWordLookup.exIdx === exIdx &&
          activeExWordLookup.word.toLowerCase() === word.toLowerCase()
        ) {
          activeExWordLookup = null;
          renderDetail(lesson);
          return;
        }

        void speakEnglishInstant(word, false, 'us');
        const hit = lookupQuickWordSync(word);
        activeExWordLookup = hit
          ? {
              lessonId: lesson.id,
              exIdx,
              word: hit.word || word,
              baseWord: hit.baseWord,
              phonetic: hit.phonetic || '',
              pos: hit.pos || '',
              meaningVi: hit.meaningVi || 'Chưa có nghĩa trong kho offline.',
            }
          : {
              lessonId: lesson.id,
              exIdx,
              word,
              phonetic: '',
              pos: '',
              meaningVi: 'Đang nạp từ điển 100K từ — nhấn lại sau giây lát hoặc mở tab Dịch Từ.',
            };
        renderDetail(lesson);
      });
    });

    examplesPane.querySelector('[data-gr-ex-wl-close]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      activeExWordLookup = null;
      renderDetail(lesson);
    });

    examplesPane.querySelector('#btn-eng-gr-ex-more')?.addEventListener('click', () => {
      const cur = examplesBankLimitByLesson.get(lesson.id) ?? 15;
      examplesBankLimitByLesson.set(lesson.id, Math.min(90, cur + 15));
      renderDetail(lesson);
    });
  }

  // 5. STEP 5: QUICK DRILLS (HERO) + SENTENCE BUILDER LAB + NEXT LESSON CTA
  if (drillPane) {
    let correctCount = 0;
    let answeredCount = 0;
    lesson.quickDrills.forEach((q, idx) => {
      const key = `${lesson.id}:${idx}`;
      if (drillAnswers[key] !== undefined) {
        answeredCount++;
        if (drillAnswers[key] === q.answerIndex) correctCount++;
      }
    });
    const drillPct =
      lesson.quickDrills.length > 0 ? Math.round((correctCount / lesson.quickDrills.length) * 100) : 0;

    // Luôn dựng câu thuộc đúng bài học đang mở.
    const sbItem =
      SENTENCE_BUILDER_CHALLENGES.find((s) => s.lessonId === lesson.id) ||
      {id:'local-'+lesson.id,lessonId:lesson.id,promptVi:lesson.coreFormulas[0].exampleVi,
        targetTokens:lesson.coreFormulas[0].exampleEn.trim().split(/\s+/),explanationVi:lesson.coreFormulas[0].note||lesson.subtitle};
    initSentenceBuilderFor(sbItem);

    const pickedHtml =
      sbPickedIndices.length === 0
        ? `<span class="eng-sb-placeholder">Nhấn vào các mảnh từ bên dưới theo đúng trật tự câu...</span>`
        : sbPickedIndices
            .map((pIdx, slot) => {
              const tok = sbShuffledPool[pIdx];
              return `<button class="eng-sb-tile is-picked" type="button" data-sb-unpick="${slot}">${esc(tok?.text || '')}</button>`;
            })
            .join('');

    const poolHtml = sbShuffledPool
      .map((tok, pIdx) => {
        const used = sbPickedIndices.includes(pIdx);
        return `<button class="eng-sb-tile${used ? ' is-used' : ''}" type="button" data-sb-pick="${pIdx}"${used ? ' disabled' : ''}>${esc(tok.text)}</button>`;
      })
      .join('');

    const sbTargetSentence = sbItem.targetTokens.join(' ');
    const sbFeedbackHtml =
      sbCheckedState === 'correct'
        ? `<div class="eng-gr-drill-fb ok"><strong>[CHÍNH XÁC]</strong> ${esc(sbItem.explanationVi)} <button class="eng-ghost-btn" type="button" data-gr-speak="${esc(sbTargetSentence)}" style="margin-left:6px;">Nghe Câu Chuẩn</button></div>`
        : sbCheckedState === 'wrong'
        ? `<div class="eng-gr-drill-fb err"><strong>[CHƯA ĐÚNG TRẬT TỰ]</strong> Đáp án chuẩn: "${esc(sbTargetSentence)}" — ${esc(sbItem.explanationVi)}</div>`
        : '';

    const sbHtml = `
      <div class="eng-gr-widget-card eng-sb-card">
        <div class="eng-tl-mode-row">
          <span class="eng-gr-sec-kicker" style="margin:0;">GHÉP CÂU CHUẨN TRẬT TỰ (SENTENCE BUILDER)</span>
          <div style="display:flex; gap:5px;">
            <button class="eng-ghost-btn" type="button" id="btn-eng-sb-reset">Xếp Lại</button>
            <button class="eng-primary-pill" style="height:27px; font-size:11.5px; padding:0 11px;" type="button" id="btn-eng-sb-check">Kiểm Tra</button>
          </div>
        </div>
        <div class="eng-sb-prompt">${esc(sbItem.promptVi)}</div>
        <div class="eng-sb-answer-tray">${pickedHtml}</div>
        <div class="eng-sb-pool">${poolHtml}</div>
        ${sbFeedbackHtml}
      </div>
    `;

    const drillsHtml = lesson.quickDrills
      .map((q, qIdx) => {
        const key = `${lesson.id}:${qIdx}`;
        const picked = drillAnswers[key];
        const optsHtml = orderedChoices(q.options, key).map(({opt,oIdx}, position) => {
            let cls = 'eng-gr-opt-btn';
            if (picked !== undefined) {
              if (oIdx === q.answerIndex) cls += ' is-correct';
              else if (oIdx === picked) cls += ' is-wrong';
            }
            return `<button class="${cls}" type="button" data-gr-q="${qIdx}" data-gr-opt="${oIdx}">${String.fromCharCode(65 + position)}. ${esc(opt)}</button>`;
          })
          .join('');
        const fbHtml =
          picked !== undefined
            ? `<div class="eng-gr-drill-fb ${picked === q.answerIndex ? 'ok' : 'err'}"><strong>${picked === q.answerIndex ? '[CHÍNH XÁC]' : '[CHƯA ĐÚNG]'}</strong> ${esc(q.explanationVi)}</div>`
            : '';
        return `
          <div class="eng-gr-drill-card eng-gr-clean-card">
            <div class="eng-gr-drill-prompt"><span class="eng-gr-q-num">Câu ${qIdx + 1}</span> ${esc(q.prompt)}</div>
            <div class="eng-gr-drill-opts">${optsHtml}</div>
            ${fbHtml}
          </div>
        `;
      })
      .join('');

    drillPane.innerHTML = `
      <div class="eng-gr-drill-summary">
        <div class="eng-gr-drill-summary-top">
          <span>Trắc nghiệm nhanh: <strong>${correctCount}/${lesson.quickDrills.length}</strong> câu đúng (${answeredCount}/${lesson.quickDrills.length} đã làm)</span>
          <div style="display:flex; gap:6px; align-items:center;">
            <button id="btn-eng-gr-reset-drill" class="eng-ghost-btn" type="button">Làm Lại</button>
            <button id="btn-eng-gr-next-after-drill" class="eng-primary-pill" style="height:28px; font-size:11.5px; padding:0 11px;" type="button">Sang Bài Tiếp</button>
          </div>
        </div>
        <div class="eng-gr-rm-progress" style="height:5px; margin-top:6px;"><div class="eng-gr-rm-fill" style="width:${drillPct}%"></div></div>
      </div>
      <div class="eng-gr-drill-list">${drillsHtml}</div>
      ${sbHtml}
    `;

    bindSpeakAndShadowButtons(drillPane);

    // Sentence Builder bindings
    drillPane.querySelectorAll<HTMLButtonElement>('[data-sb-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pIdx = Number(btn.dataset.sbPick);
        if (!Number.isNaN(pIdx) && !sbPickedIndices.includes(pIdx)) {
          sbPickedIndices.push(pIdx);
          sbCheckedState = 'idle';
          renderDetail(lesson);
        }
      });
    });
    drillPane.querySelectorAll<HTMLButtonElement>('[data-sb-unpick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.sbUnpick);
        if (!Number.isNaN(slot)) {
          sbPickedIndices.splice(slot, 1);
          sbCheckedState = 'idle';
          renderDetail(lesson);
        }
      });
    });
    drillPane.querySelector('#btn-eng-sb-reset')?.addEventListener('click', () => {
      sbPickedIndices = [];
      sbCheckedState = 'idle';
      renderDetail(lesson);
    });
    drillPane.querySelector('#btn-eng-sb-check')?.addEventListener('click', () => {
      if (sbPickedIndices.length === 0) return;
      const built = sbPickedIndices.map((i) => sbShuffledPool[i]?.text || '').join(' ').trim();
      sbCheckedState = built === sbTargetSentence ? 'correct' : 'wrong';
      if (sbCheckedState === 'correct') {
        void speakEnglishInstant(sbTargetSentence, false, 'us');
      }
      renderDetail(lesson);
    });

    drillPane.querySelectorAll<HTMLButtonElement>('[data-gr-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qIdx = Number(btn.dataset.grQ);
        const oIdx = Number(btn.dataset.grOpt);
        if (!Number.isNaN(qIdx) && !Number.isNaN(oIdx)) {
          const key=lesson.id+':'+qIdx;
          const drill=lesson.quickDrills[qIdx];
          if(!drill||!drill.options[oIdx]||drillAnswers[key]===oIdx)return;
          drillAnswers[key]=oIdx;
          depsRef.academy?.log('Ngữ pháp',drill.prompt,oIdx===drill.answerIndex,drill.options[drill.answerIndex]);
          const allCorrect = lesson.quickDrills.every(
            (q, i) => drillAnswers[`${lesson.id}:${i}`] === q.answerIndex
          );
          if (allCorrect && lesson.quickDrills.length > 0) {
            completedLessonIds.add(lesson.id);
          }
          saveGrammarProgress();
          updateStatsBadge();
          renderSidebar(getFilteredLessons());
          renderDetail(lesson);
        }
      });
    });

    drillPane.querySelector('#btn-eng-gr-reset-drill')?.addEventListener('click', () => {
      lesson.quickDrills.forEach((_, idx) => {
        delete drillAnswers[`${lesson.id}:${idx}`];
      });
      completedLessonIds.delete(lesson.id);
      saveGrammarProgress();
      updateStatsBadge();
      renderSidebar(getFilteredLessons());
      renderDetail(lesson);
    });

    drillPane.querySelector('#btn-eng-gr-next-after-drill')?.addEventListener('click', () => {
      navigateRelativeLesson(1);
    });
  }

  setInnerTab(activeInnerTab);
  if (stageScrollEl) {
    stageScrollEl.scrollTop = prevStageScrollTop;
  }
}

async function handleHeaderAskAi(): Promise<void> {
  const filtered = getFilteredLessons();
  const lesson = getActiveLesson(filtered);
  if (!lesson || !depsRef.onAskAi) return;

  if (aiDrawerVisible && aiCacheByLesson.has(lesson.id)) {
    aiDrawerVisible = false;
    renderDetail(lesson);
    return;
  }

  aiDrawerVisible = true;
  if (aiCacheByLesson.has(lesson.id)) {
    renderDetail(lesson);
    return;
  }

  aiLoadingLessonId = lesson.id;
  renderDetail(lesson);
  try {
    const reply = await depsRef.onAskAi(lesson);
    aiCacheByLesson.set(lesson.id, reply);
  } catch {
    aiCacheByLesson.set(
      lesson.id,
      '[WARN] Không thể kết nối AI ngay lúc này. Bạn vẫn có thể học đầy đủ ngoại tuyến theo bảng ngữ pháp chuẩn bên dưới.'
    );
  } finally {
    if (aiLoadingLessonId === lesson.id) aiLoadingLessonId = '';
    if(activeLessonId===lesson.id&&activeViewMode==='lessons')renderDetail(lesson);
  }
}

function renderAll(): void {
  updateStatsBadge();
  syncViewMode();
  if(activeViewMode==='academy'&&depsRef.academy){
    renderAcademy({...depsRef.academy,book:id=>{
      activeCategory='all';activeLevel='all';onlyUncompleted=false;searchQuery='';
      const input=document.getElementById('eng-gr-search') as HTMLInputElement;
      if(input)input.value='';
      activeViewMode='lessons';selectLessonById(id,true);
    }});
    return;
  }
  if (activeViewMode === 'roadmaps') {
    renderRoadmapsView();
    return;
  }
  if (activeViewMode === 'diagnostics') {
    renderDiagnosticsView();
    return;
  }
  if (activeViewMode === 'reference') {
    const refHost = document.getElementById('eng-gr-reference-view');
    if (refHost) {
      renderReferenceHub(refHost, {
        onPracticeSpeaking: depsRef.onPracticeSpeaking,
      });
    }
    return;
  }
  renderCategorySelect();
  const filtered = getFilteredLessons();
  syncFilterControls(filtered.length);
  const active = getActiveLesson(filtered);
  renderSidebar(filtered);
  renderDetail(active);
}

export function showAcademy(id:string,task?:string){
  activeViewMode='academy';prepareAcademy(id,task);
}
// Các bài kiểm tra và giáo trình dùng chung câu hỏi, kể cả khi thứ tự lựa chọn thay đổi.
export function syncGrammarDrill(prompt:string,ok:boolean){
  const item=ENGLISH_GRAMMAR_LESSONS.find(l=>l.quickDrills.some(q=>q.prompt===prompt));
  if(!item)return;
  const i=item.quickDrills.findIndex(q=>q.prompt===prompt);
  const key=item.id+':'+i,correct=item.quickDrills[i].answerIndex;
  if(ok)drillAnswers[key]=correct;
  else if(drillAnswers[key]===undefined||drillAnswers[key]===correct)drillAnswers[key]=-1;
  if(item.quickDrills.every((q,j)=>drillAnswers[item.id+':'+j]===q.answerIndex))completedLessonIds.add(item.id);
  else completedLessonIds.delete(item.id);
  saveGrammarProgress();
}

export function refreshEnglishGrammarTab(): void {
  renderAll();
}

export function initEnglishGrammarTab(deps: GrammarTabDeps = {}): void {
  depsRef = deps;
  if(!deps.academy)activeViewMode="lessons";
  if (initialized) return;
  initialized = true;

  loadGrammarProgress();
  const label=document.querySelector('[data-gr-view="lessons"]');if(label)label.textContent='Giáo trình · '+ENGLISH_GRAMMAR_LESSONS.length;
  loadFormulaPrefs();

  document.querySelectorAll<HTMLButtonElement>('#eng-pane-grammar [data-gr-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if(activeViewMode==='lessons'&&btn.dataset.grView==='academy')prepareAcademy(activeLessonId);
      activeViewMode = (btn.dataset.grView as GrammarViewMode) || 'lessons';
      renderAll();
    });
  });

  const searchInp = document.getElementById('eng-gr-search') as HTMLInputElement | null;
  searchInp?.addEventListener('input', () => {
    searchQuery = searchInp.value;
    if (activeViewMode !== 'lessons' && searchQuery.trim()) {
      activeViewMode = 'lessons';
    }
    renderAll();
  });

  const catSel = document.getElementById('eng-gr-cat-select') as HTMLSelectElement | null;
  catSel?.addEventListener('change', () => {
    activeCategory = (catSel.value as GrammarCategoryId) || 'all';
    activeViewMode = 'lessons';
    renderAll();
  });

  const lvlSel = document.getElementById('eng-gr-level-select') as HTMLSelectElement | null;
  lvlSel?.addEventListener('change', () => {
    activeLevel = (lvlSel.value as LevelFilter) || 'all';
    activeViewMode = 'lessons';
    renderAll();
  });

  document.getElementById('btn-eng-gr-uncompleted')?.addEventListener('click', () => {
    onlyUncompleted = !onlyUncompleted;
    renderAll();
  });

  document.getElementById('btn-eng-gr-prev')?.addEventListener('click', () => {
    navigateRelativeLesson(-1);
  });

  document.getElementById('btn-eng-gr-next')?.addEventListener('click', () => {
    navigateRelativeLesson(1);
  });

  document.getElementById('btn-eng-gr-ai-header')?.addEventListener('click', () => {
    void handleHeaderAskAi();
  });

  document.querySelectorAll<HTMLButtonElement>('#eng-pane-grammar [data-gr-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = (btn.dataset.grSubtab as GrammarInnerTab) || 'method';
      setInnerTab(tab);
    });
  });

  document.getElementById('btn-eng-gr-mark-done')?.addEventListener('click', () => {
    if (!activeLessonId) return;
    if (completedLessonIds.has(activeLessonId)) {
      completedLessonIds.delete(activeLessonId);
    } else {
      completedLessonIds.add(activeLessonId);
    }
    saveGrammarProgress();
    renderAll();
  });

  renderAll();

  void preloadMassiveOfflineDict();
  void preloadExamplesBank().then((cnt) => {
    if (cnt > 0 && activeViewMode === 'lessons') {
      renderDetail(getActiveLesson(getFilteredLessons()));
    }
  });
}
