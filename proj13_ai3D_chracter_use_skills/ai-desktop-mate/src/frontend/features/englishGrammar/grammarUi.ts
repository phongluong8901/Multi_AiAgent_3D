/**
 * Interactive Textbook English Grammar Tab Controller for Duck English Coach Studio.
 * Provides category/CEFR filtering, keyword search, 4 uncluttered study sub-tabs,
 * TTS pronunciation playback, reference tables, and interactive quick drills.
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
import { speakEnglishTts } from '../voiceTts';

type GrammarInnerTab = 'method' | 'tables' | 'mistakes' | 'drill';
type LevelFilter = 'all' | GrammarLevel;

export interface GrammarTabDeps {
  onAskAi?: (lesson: GrammarLessonItem) => Promise<string>;
}

let depsRef: GrammarTabDeps = {};
let initialized = false;
let activeCategory: GrammarCategoryId = 'all';
let activeLevel: LevelFilter = 'all';
let searchQuery = '';
let activeLessonId: string = ENGLISH_GRAMMAR_LESSONS[0]?.id || '';
let activeInnerTab: GrammarInnerTab = 'method';
const drillAnswers: Record<string, number> = {};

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

function bindSpeakButtons(root: HTMLElement): void {
  root.querySelectorAll<HTMLButtonElement>('[data-gr-speak]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const txt = btn.dataset.grSpeak || '';
      if (txt) void speakEnglishTts(txt, false);
    });
  });
}

function renderSidebar(filtered: GrammarLessonItem[]): void {
  const listEl = document.getElementById('eng-gr-list');
  if (!listEl) return;

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="eng-gr-empty">Không có chuyên đề ngữ pháp nào khớp từ khóa hiện tại.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((item) => {
      const act = item.id === activeLessonId ? ' active' : '';
      return `
        <button class="eng-gr-lesson-btn${act}" type="button" data-gr-lesson="${item.id}">
          <div class="eng-gr-lesson-meta">
            <span class="eng-gr-order">Bài ${item.order}</span>
            <span class="eng-gr-lvl lvl-${item.level.toLowerCase()}">${esc(item.level)}</span>
          </div>
          <div class="eng-gr-lesson-name">${esc(item.title)}</div>
        </button>
      `;
    })
    .join('');

  listEl.querySelectorAll<HTMLButtonElement>('[data-gr-lesson]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.dataset.grLesson || '';
      if (!lid) return;
      activeLessonId = lid;
      renderAll();
    });
  });
}

function renderDetail(lesson: GrammarLessonItem | null): void {
  const titleEl = document.getElementById('eng-gr-detail-title');
  const subEl = document.getElementById('eng-gr-detail-sub');
  const refEl = document.getElementById('eng-gr-detail-ref');
  const lvlEl = document.getElementById('eng-gr-detail-lvl');
  const methodPane = document.getElementById('eng-gr-pane-method');
  const tablesPane = document.getElementById('eng-gr-pane-tables');
  const mistakesPane = document.getElementById('eng-gr-pane-mistakes');
  const drillPane = document.getElementById('eng-gr-pane-drill');

  if (!lesson) {
    if (titleEl) titleEl.textContent = 'Không tìm thấy chuyên đề';
    if (subEl) subEl.textContent = 'Hãy xóa từ khóa tìm kiếm hoặc chọn lại mục Tất Cả.';
    if (refEl) refEl.textContent = '';
    if (lvlEl) lvlEl.textContent = '';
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

  // 1. TAB METHOD & CORE FORMULAS
  if (methodPane) {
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
              <button class="btn-mini-action eng-gr-speak-btn" type="button" data-gr-speak="${esc(f.exampleEn)}" title="Nghe phát âm ví dụ">Nghe Mẫu</button>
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
    bindSpeakButtons(methodPane);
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
              <button class="btn-mini-action eng-gr-speak-btn" type="button" data-gr-speak="${esc(r.exampleEn)}">Nghe</button>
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
    bindSpeakButtons(tablesPane);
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
    bindSpeakButtons(mistakesPane);
  }

  // 4. TAB INTERACTIVE QUICK DRILLS + AI EXPLAIN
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
      <div class="eng-gr-drill-head">
        <span class="badge">Kết quả bài này: ${correctCount}/${lesson.quickDrills.length} (đã làm ${answeredCount})</span>
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <button id="btn-eng-gr-reset-drill" class="btn-mini-action" type="button">Làm Lại</button>
          <button id="btn-eng-gr-ask-ai" class="btn-mini-action eng-btn-accent" type="button">Hỏi Vịt AI Giảng Sâu</button>
        </div>
      </div>
      <div class="eng-gr-drill-list">${drillsHtml}</div>
      <div id="eng-gr-ai-box" class="eng-gr-ai-box" style="display: none;"></div>
    `;

    drillPane.querySelectorAll<HTMLButtonElement>('[data-gr-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qIdx = Number(btn.dataset.grQ);
        const oIdx = Number(btn.dataset.grOpt);
        if (!Number.isNaN(qIdx) && !Number.isNaN(oIdx)) {
          drillAnswers[`${lesson.id}:${qIdx}`] = oIdx;
          renderDetail(lesson);
        }
      });
    });

    drillPane.querySelector('#btn-eng-gr-reset-drill')?.addEventListener('click', () => {
      lesson.quickDrills.forEach((_, idx) => {
        delete drillAnswers[`${lesson.id}:${idx}`];
      });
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

  const statsEl = document.getElementById('eng-gr-stats');
  if (statsEl) {
    const st = getGrammarStats();
    statsEl.textContent = `${st.lessons} Chuyên đề • ${st.formulas} Cấu trúc & Bảng • ${st.drills} Bài tập`;
  }

  const searchInp = document.getElementById('eng-gr-search') as HTMLInputElement | null;
  searchInp?.addEventListener('input', () => {
    searchQuery = searchInp.value;
    renderAll();
  });

  document.querySelectorAll<HTMLButtonElement>('#eng-pane-grammar [data-gr-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeLevel = (btn.dataset.grLevel as LevelFilter) || 'all';
      renderAll();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#eng-pane-grammar [data-gr-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = (btn.dataset.grSubtab as GrammarInnerTab) || 'method';
      setInnerTab(tab);
    });
  });

  renderAll();
}
