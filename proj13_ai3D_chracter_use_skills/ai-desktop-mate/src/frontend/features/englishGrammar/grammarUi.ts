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
import { speakEnglishTts } from '../voiceTts';

type GrammarInnerTab = 'method' | 'tables' | 'mistakes' | 'drill';
type GrammarViewMode = 'lessons' | 'roadmaps' | 'diagnostics' | 'reference';
type LevelFilter = 'all' | GrammarLevel;

export interface GrammarTabDeps {
  onAskAi?: (lesson: GrammarLessonItem) => Promise<string>;
  onPracticeSpeaking?: (sentenceEn: string, noteVi: string) => void;
}

const GRAMMAR_PROGRESS_STORAGE_KEY = 'mate_eng_grammar_progress_v1';

interface SavedGrammarProgress {
  drillAnswers: Record<string, number>;
  completedIds: string[];
}

let depsRef: GrammarTabDeps = {};
let initialized = false;
let activeViewMode: GrammarViewMode = 'lessons';
let activeRoadmapTrack: GrammarRoadmapTrackId = 'foundation';
let activeCategory: GrammarCategoryId = 'all';
let activeLevel: LevelFilter = 'all';
let searchQuery = '';
let activeLessonId: string = ENGLISH_GRAMMAR_LESSONS[0]?.id || '';
let activeInnerTab: GrammarInnerTab = 'method';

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
    if (activeLevel !== 'all' && item.level !== activeLevel) return false;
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
  for (const item of ENGLISH_GRAMMAR_LESSONS) {
    item.quickDrills.forEach((q, idx) => {
      if (drillAnswers[`${item.id}:${idx}`] === q.answerIndex) totalCorrect++;
    });
  }
  statsEl.textContent = `${completedLessonIds.size}/${st.lessons} Chuyên đề • ${st.formulas} Cấu trúc • Đúng ${totalCorrect}/${st.drills} câu`;
}

function syncViewMode(): void {
  document.querySelectorAll<HTMLButtonElement>('#eng-pane-grammar [data-gr-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.grView === activeViewMode);
  });
  const catStrip = document.getElementById('eng-gr-cat-strip');
  const lessonsView = document.getElementById('eng-gr-lessons-view');
  const roadmapsView = document.getElementById('eng-gr-roadmaps-view');
  const diagView = document.getElementById('eng-gr-diagnostics-view');
  const refView = document.getElementById('eng-gr-reference-view');
  if (catStrip) catStrip.style.display = activeViewMode === 'lessons' ? '' : 'none';
  if (lessonsView) lessonsView.style.display = activeViewMode === 'lessons' ? '' : 'none';
  if (roadmapsView) roadmapsView.style.display = activeViewMode === 'roadmaps' ? 'flex' : 'none';
  if (diagView) diagView.style.display = activeViewMode === 'diagnostics' ? 'flex' : 'none';
  if (refView) refView.style.display = activeViewMode === 'reference' ? 'flex' : 'none';
}

function renderCategoryStrip(): void {
  const strip = document.getElementById('eng-gr-cat-strip');
  if (!strip) return;

  strip.innerHTML = GRAMMAR_CATEGORIES.map((cat) => {
    const cnt =
      cat.id === 'all'
        ? ENGLISH_GRAMMAR_LESSONS.length
        : ENGLISH_GRAMMAR_LESSONS.filter((x) => x.category === cat.id).length;
    const act = cat.id === activeCategory ? ' active' : '';
    return `<button class="eng-gr-cat-pill${act}" type="button" data-gr-cat="${cat.id}">${esc(cat.label)}<span class="eng-gr-cat-cnt">${cnt}</span></button>`;
  }).join('');

  strip.querySelectorAll<HTMLButtonElement>('[data-gr-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = (btn.dataset.grCat as GrammarCategoryId) || 'all';
      renderAll();
    });
  });
}

function syncLevelButtons(): void {
  document.querySelectorAll<HTMLButtonElement>('#eng-pane-grammar [data-gr-level]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.grLevel === activeLevel);
  });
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
    drill: 'eng-gr-pane-drill',
  };
  (Object.keys(panes) as GrammarInnerTab[]).forEach((k) => {
    const el = document.getElementById(panes[k]);
    if (el) el.style.display = k === tab ? 'flex' : 'none';
  });
}

function bindSpeakAndShadowButtons(root: HTMLElement): void {
  root.querySelectorAll<HTMLButtonElement>('[data-gr-speak]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const txt = btn.dataset.grSpeak || '';
      if (txt) void speakEnglishTts(txt, false);
    });
  });
  root.querySelectorAll<HTMLButtonElement>('[data-gr-shadow-en]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const en = btn.dataset.grShadowEn || '';
      const vi = btn.dataset.grShadowVi || '';
      if (en && depsRef.onPracticeSpeaking) {
        depsRef.onPracticeSpeaking(en, vi);
      }
    });
  });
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
            <span class="eng-tl-formula">${esc(active.formula)}</span>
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
              <button class="eng-ipa-btn ${cls}${p.sym === activePhoneme.sym ? ' active' : ''}" type="button" data-gr-ipa="${esc(p.sym)}" title="${esc(p.sampleWord)} — ${esc(p.tipVi)}">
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
        <div class="eng-gr-sec-title">BẢNG PHIÊN ÂM IPA 44 ÂM TƯƠNG TÁC (BẤM ĐỂ NGHE MẪU &amp; KHẨU HÌNH)</div>
        <div class="eng-ipa-inspector">
          <div class="eng-ipa-ins-left">
            <span class="eng-ipa-big-sym">/${esc(activePhoneme.sym)}/</span>
            <div>
              <div class="eng-ipa-ins-pair"><strong>Cặp tối thiểu:</strong> ${esc(activePhoneme.pairContrast)}</div>
              <div class="eng-ipa-ins-tip"><strong>Khẩu hình:</strong> ${esc(activePhoneme.tipVi)}</div>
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
              <span class="eng-gr-order">Bài ${h.lesson.order} • ${esc(h.lesson.level)}</span>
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
                <span class="eng-gr-lvl lvl-${item.level.toLowerCase()}">${esc(item.level)}</span>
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
      activeLessonId = lid;
      activeInnerTab = 'method';
      renderAll();
    });
  });

  listEl.querySelectorAll<HTMLButtonElement>('[data-gr-lesson]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.dataset.grLesson || '';
      if (!lid) return;
      activeLessonId = lid;
      renderAll();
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
            <div style="font-size:11px; opacity:0.75;">Bài ${lsn.order} • ${esc(lsn.level)} • ${lsn.coreFormulas.length} công thức • ${lsn.quickDrills.length} bài tập</div>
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
  const titleEl = document.getElementById('eng-gr-detail-title');
  const subEl = document.getElementById('eng-gr-detail-sub');
  const refEl = document.getElementById('eng-gr-detail-ref');
  const lvlEl = document.getElementById('eng-gr-detail-lvl');
  const markBtn = document.getElementById('btn-eng-gr-mark-done') as HTMLButtonElement | null;
  const methodPane = document.getElementById('eng-gr-pane-method');
  const tablesPane = document.getElementById('eng-gr-pane-tables');
  const mistakesPane = document.getElementById('eng-gr-pane-mistakes');
  const drillPane = document.getElementById('eng-gr-pane-drill');

  if (!lesson) {
    if (titleEl) titleEl.textContent = 'Không tìm thấy chuyên đề';
    if (subEl) subEl.textContent = 'Hãy xóa từ khóa tìm kiếm hoặc chọn lại mục Tất Cả.';
    if (refEl) refEl.textContent = '';
    if (lvlEl) lvlEl.textContent = '';
    if (markBtn) markBtn.style.display = 'none';
    if (methodPane) methodPane.innerHTML = '';
    if (tablesPane) tablesPane.innerHTML = '';
    if (mistakesPane) mistakesPane.innerHTML = '';
    if (drillPane) drillPane.innerHTML = '';
    return;
  }

  if (titleEl) titleEl.textContent = `${lesson.order}. ${lesson.title}`;
  if (subEl) subEl.textContent = lesson.subtitle;
  if (refEl) refEl.textContent = lesson.textbookRef;
  if (lvlEl) {
    lvlEl.textContent = lesson.level;
    lvlEl.className = `eng-gr-lvl lvl-${lesson.level.toLowerCase()}`;
  }
  if (markBtn) {
    const isDone = completedLessonIds.has(lesson.id);
    markBtn.style.display = '';
    markBtn.classList.toggle('active', isDone);
    markBtn.textContent = isDone ? 'Đã Hoàn Thành' : 'Đánh Dấu Đã Hiểu';
  }

  // 1. TAB METHOD & CORE FORMULAS (+ Interactive Timeline / Contrast / IPA / Decision Tree)
  if (methodPane) {
    const widgetHtml = buildInteractiveWidgetHtml(lesson);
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

    const formulasHtml = lesson.coreFormulas
      .map(
        (f) => `
          <div class="eng-gr-formula-card">
            <div class="eng-gr-formula-top">
              <span class="eng-gr-formula-label">${esc(f.label)}</span>
              <div style="display:flex; gap:5px; flex-shrink:0;">
                <button class="btn-mini-action eng-gr-speak-btn" type="button" data-gr-speak="${esc(f.exampleEn)}" title="Nghe phát âm ví dụ">Nghe Mẫu</button>
                <button class="btn-mini-action eng-gr-shadow-btn" type="button" data-gr-shadow-en="${esc(f.exampleEn)}" data-gr-shadow-vi="${esc(f.exampleVi)}" title="Gửi câu này sang Tab Luyện Nói Shadowing">Luyện Nói</button>
              </div>
            </div>
            <div class="eng-gr-formula-struct">${esc(f.structure)}</div>
            <div class="eng-gr-formula-ex-en">${esc(f.exampleEn)}</div>
            <div class="eng-gr-formula-ex-vi">${esc(f.exampleVi)}</div>
            ${f.note ? `<div class="eng-gr-formula-note">${esc(f.note)}</div>` : ''}
          </div>
        `
      )
      .join('');

    const signalsHtml = lesson.signalWords
      .map((s) => `<span class="eng-gr-signal-chip">${esc(s)}</span>`)
      .join('');

    methodPane.innerHTML = `
      ${widgetHtml}
      <div class="eng-gr-section">
        <div class="eng-gr-sec-title">PHƯƠNG PHÁP &amp; CÁCH HỌC CHUẨN</div>
        <ol class="eng-gr-method-list">${methodHtml}</ol>
      </div>
      <div class="eng-gr-section">
        <div class="eng-gr-sec-title">CÔNG THỨC &amp; CẤU TRÚC CỐT LÕI (${lesson.coreFormulas.length})</div>
        <div class="eng-gr-formula-list">${formulasHtml}</div>
      </div>
      <div class="eng-gr-section">
        <div class="eng-gr-sec-title">DẤU HIỆU NHẬN BIẾT &amp; TỪ KHÓA NHỚ NHANH</div>
        <div class="eng-gr-signal-wrap">${signalsHtml}</div>
      </div>
    `;
    bindSpeakAndShadowButtons(methodPane);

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
        if (hit) void speakEnglishTts(hit.speakText, true);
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

  // 2. TAB USAGE RULES & REFERENCE TABLE
  if (tablesPane) {
    const rulesHtml = lesson.usageRules
      .map(
        (r) => `
          <div class="eng-gr-rule-card">
            <div class="eng-gr-rule-text">${esc(r.rule)}</div>
            <div class="eng-gr-rule-ex-row">
              <div class="eng-gr-formula-ex-en">${esc(r.exampleEn)}</div>
              <div style="display:flex; gap:5px; flex-shrink:0;">
                <button class="btn-mini-action eng-gr-speak-btn" type="button" data-gr-speak="${esc(r.exampleEn)}">Nghe</button>
                <button class="btn-mini-action eng-gr-shadow-btn" type="button" data-gr-shadow-en="${esc(r.exampleEn)}" data-gr-shadow-vi="${esc(r.exampleVi)}">Luyện Nói</button>
              </div>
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
          <div class="eng-gr-sec-title">${esc(t.title.toUpperCase())}</div>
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
      <div class="eng-gr-section">
        <div class="eng-gr-sec-title">QUY TẮC SỬ DỤNG CHUẨN SÁCH NGỮ PHÁP</div>
        <div class="eng-gr-rules-list">${rulesHtml}</div>
      </div>
      ${tableHtml}
    `;
    bindSpeakAndShadowButtons(tablesPane);
  }

  // 3. TAB COMMON MISTAKES
  if (mistakesPane) {
    const mistakesHtml = lesson.commonMistakes
      .map(
        (m) => `
          <div class="eng-gr-mistake-card">
            <div class="eng-gr-mistake-wrong">
              <span class="eng-gr-tag-wrong">SAI</span>
              <span class="eng-gr-strike">${esc(m.wrong)}</span>
            </div>
            <div class="eng-gr-mistake-right">
              <span class="eng-gr-tag-right">ĐÚNG</span>
              <span>${esc(m.right)}</span>
              <button class="btn-mini-action eng-gr-speak-btn" type="button" data-gr-speak="${esc(m.right)}" style="margin-left: auto;">Nghe câu đúng</button>
            </div>
            <div class="eng-gr-mistake-reason">${esc(m.reason)}</div>
          </div>
        `
      )
      .join('');

    mistakesPane.innerHTML = `
      <div class="eng-gr-section">
        <div class="eng-gr-sec-title">LỖI KINH ĐIỂN NGƯỜI HỌC HAY MẮC &amp; CÁCH SỬA</div>
        <div class="eng-gr-mistakes-list">${mistakesHtml}</div>
      </div>
    `;
    bindSpeakAndShadowButtons(mistakesPane);
  }

  // 4. TAB INTERACTIVE QUICK DRILLS + SENTENCE BUILDER LAB + AI EXPLAIN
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

    // Sentence Builder Lab (matched to lesson, or rotated across all 16 challenges)
    const sbItem =
      SENTENCE_BUILDER_CHALLENGES.find((s) => s.lessonId === lesson.id) ||
      SENTENCE_BUILDER_CHALLENGES[(lesson.order - 1) % SENTENCE_BUILDER_CHALLENGES.length];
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
        ? `<div class="eng-gr-drill-fb ok"><strong>[CHÍNH XÁC]</strong> ${esc(sbItem.explanationVi)} <button class="btn-mini-action eng-gr-speak-btn" type="button" data-gr-speak="${esc(sbTargetSentence)}" style="margin-left:6px;">Nghe Câu Chuẩn</button></div>`
        : sbCheckedState === 'wrong'
        ? `<div class="eng-gr-drill-fb err"><strong>[CHƯA ĐÚNG TRẬT TỰ]</strong> Đáp án chuẩn: "${esc(sbTargetSentence)}" — ${esc(sbItem.explanationVi)}</div>`
        : '';

    const sbHtml = `
      <div class="eng-gr-widget-card eng-sb-card">
        <div class="eng-tl-mode-row">
          <span class="eng-gr-sec-title" style="margin:0;">THỰC HÀNH GHÉP CÂU CHUẨN TRẬT TỰ (SENTENCE BUILDER)</span>
          <div style="display:flex; gap:5px;">
            <button class="btn-mini-action" type="button" id="btn-eng-sb-reset">Xóa Xếp Lại</button>
            <button class="btn-mini-action eng-btn-green" type="button" id="btn-eng-sb-check">Kiểm Tra Câu</button>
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
        const optsHtml = q.options
          .map((opt, oIdx) => {
            let cls = 'eng-gr-opt-btn';
            if (picked !== undefined) {
              if (oIdx === q.answerIndex) cls += ' is-correct';
              else if (oIdx === picked) cls += ' is-wrong';
            }
            return `<button class="${cls}" type="button" data-gr-q="${qIdx}" data-gr-opt="${oIdx}">${String.fromCharCode(65 + oIdx)}. ${esc(opt)}</button>`;
          })
          .join('');
        const fbHtml =
          picked !== undefined
            ? `<div class="eng-gr-drill-fb ${picked === q.answerIndex ? 'ok' : 'err'}"><strong>${picked === q.answerIndex ? '[CHÍNH XÁC]' : '[CHƯA ĐÚNG]'}</strong> ${esc(q.explanationVi)}</div>`
            : '';
        return `
          <div class="eng-gr-drill-card">
            <div class="eng-gr-drill-prompt">Câu ${qIdx + 1}: ${esc(q.prompt)}</div>
            <div class="eng-gr-drill-opts">${optsHtml}</div>
            ${fbHtml}
          </div>
        `;
      })
      .join('');

    drillPane.innerHTML = `
      ${sbHtml}
      <div class="eng-gr-drill-head">
        <span class="badge">Trắc nghiệm bài này: ${correctCount}/${lesson.quickDrills.length} (đã làm ${answeredCount})</span>
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <button id="btn-eng-gr-reset-drill" class="btn-mini-action" type="button">Làm Lại</button>
          <button id="btn-eng-gr-ask-ai" class="btn-mini-action eng-btn-accent" type="button">Hỏi Vịt AI Giảng Sâu</button>
        </div>
      </div>
      <div class="eng-gr-drill-list">${drillsHtml}</div>
      <div id="eng-gr-ai-box" class="eng-gr-ai-box" style="display: none;"></div>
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
        void speakEnglishTts(sbTargetSentence, false);
      }
      renderDetail(lesson);
    });

    drillPane.querySelectorAll<HTMLButtonElement>('[data-gr-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qIdx = Number(btn.dataset.grQ);
        const oIdx = Number(btn.dataset.grOpt);
        if (!Number.isNaN(qIdx) && !Number.isNaN(oIdx)) {
          drillAnswers[`${lesson.id}:${qIdx}`] = oIdx;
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
      saveGrammarProgress();
      updateStatsBadge();
      renderDetail(lesson);
    });

    drillPane.querySelector('#btn-eng-gr-ask-ai')?.addEventListener('click', async () => {
      const aiBox = drillPane.querySelector('#eng-gr-ai-box') as HTMLElement | null;
      if (!aiBox || !depsRef.onAskAi) return;
      aiBox.style.display = 'block';
      aiBox.textContent = '[AI] Đang tổng hợp mẹo ghi nhớ & ví dụ mở rộng cho chuyên đề này...';
      try {
        const reply = await depsRef.onAskAi(lesson);
        aiBox.textContent = reply;
      } catch {
        aiBox.textContent = '[WARN] Không thể kết nối AI ngay lúc này. Bạn vẫn có thể học đầy đủ ngoại tuyến theo bảng ngữ pháp chuẩn ở trên.';
      }
    });
  }

  setInnerTab(activeInnerTab);
}

function renderAll(): void {
  updateStatsBadge();
  syncViewMode();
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
  renderCategoryStrip();
  syncLevelButtons();
  const filtered = getFilteredLessons();
  const active = getActiveLesson(filtered);
  renderSidebar(filtered);
  renderDetail(active);
}

export function refreshEnglishGrammarTab(): void {
  renderAll();
}

export function initEnglishGrammarTab(deps: GrammarTabDeps = {}): void {
  depsRef = deps;
  if (initialized) return;
  initialized = true;

  loadGrammarProgress();

  document.querySelectorAll<HTMLButtonElement>('#eng-pane-grammar [data-gr-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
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

  document.querySelectorAll<HTMLButtonElement>('#eng-pane-grammar [data-gr-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeLevel = (btn.dataset.grLevel as LevelFilter) || 'all';
      activeViewMode = 'lessons';
      renderAll();
    });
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
}
