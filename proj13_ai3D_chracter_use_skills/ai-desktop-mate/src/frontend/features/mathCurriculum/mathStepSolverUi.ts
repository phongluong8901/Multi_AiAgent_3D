import { answerAdvice } from './expression';
import { recordPractice } from './studyMemory';
import { applied } from './appliedLessons';
import { renderInlineMath } from './mathRender';
import {
  STEP_SOLVER_CATEGORIES,
  checkStepAnswer,
  generateInfiniteMathProblem,
  getMathProblemsBankCount,
  getMathProblemsBankSync,
  preloadMathProblemsBank,
  type MathStepProblem,
  type StepSolverCategory,
  type StepSolverDiff,
} from './mathStepSolverEngine';

const SOLVER_PROGRESS_KEY = 'mate_mm_step_solver_stats_v1';

interface SolverStats {
  solvedCount: number;
  streak: number;
  solvedIds: string[];
}

let activeCategory: StepSolverCategory = 'all';
let activeDifficulty: StepSolverDiff = 'all';
let bankIndex = 0;
let activeProblem: MathStepProblem | null = null;
let stepInputs: string[] = [];
let stepStates: Array<'idle' | 'ok' | 'err'> = [];
let unlockedHintTier = 0; // 0 = none, 1 = formula, 2 = step 1, 3 = full solution
let problemRecordedSolved = false;
let problemFailed = false;
let started = 0;
const seenGeneratedStatements = new Set<string>();
const solvedIdSet = new Set<string>();
let stats: SolverStats = { solvedCount: 0, streak: 0, solvedIds: [] };
let statsLoaded = false;

function esc(s: string): string {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadSolverStats(): void {
  if (statsLoaded) return;
  statsLoaded = true;
  try {
    const raw = localStorage.getItem(SOLVER_PROGRESS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<SolverStats>;
    stats.solvedCount = Number(parsed.solvedCount) || 0;
    stats.streak = Number(parsed.streak) || 0;
    if (Array.isArray(parsed.solvedIds)) {
      parsed.solvedIds.forEach((id) => {
        if (typeof id === 'string') solvedIdSet.add(id);
      });
    }
  } catch {
    // ignore corrupted storage
  }
}

function saveSolverStats(): void {
  try {
    stats.solvedIds = Array.from(solvedIdSet);
    localStorage.setItem(SOLVER_PROGRESS_KEY, JSON.stringify(stats));
  } catch {
    // ignore quota errors
  }
}

function getFilteredBankProblems(): MathStepProblem[] {
  const all = getMathProblemsBankSync();
  if (all.length === 0) return [];
  return all.filter(
    (p) =>
      (activeCategory === 'all' || p.category === activeCategory) &&
      (activeDifficulty === 'all' || p.difficulty === activeDifficulty)
  );
}

function loadProblemIntoWorkspace(prob: MathStepProblem): void {
  activeProblem = prob;
  stepInputs = prob.steps.map(() => '');
  stepStates = prob.steps.map(() => 'idle');
  unlockedHintTier = 0;
  problemRecordedSolved = false;
  problemFailed = false;
  started = Date.now();
}

function ensureActiveProblem(): MathStepProblem {
  if (activeProblem) return activeProblem;
  const filtered = getFilteredBankProblems();
  if (filtered.length > 0) {
    bankIndex = ((bankIndex % filtered.length) + filtered.length) % filtered.length;
    loadProblemIntoWorkspace(filtered[bankIndex]);
    return activeProblem!;
  }
  const gen = generateInfiniteMathProblem(activeCategory, activeDifficulty, seenGeneratedStatements);
  loadProblemIntoWorkspace(gen);
  return activeProblem!;
}

function recordFailure(p:MathStepProblem) {
  if (!problemFailed && !problemRecordedSolved) recordPractice(p,false,started,unlockedHintTier);
  problemFailed = true;
  stats.streak = 0;
  saveSolverStats();
}

export function repeatTopic(topic:string) {
  if(startLessonPractice(topic))return;
  const match=getMathProblemsBankSync().find(p=>(p.linkedTopic||p.category)===topic);
  if(!match)return;
  activeCategory=match.category;
  activeDifficulty='all';
  const choices=getFilteredBankProblems().filter(p=>(p.linkedTopic||p.category)===topic);
  const next=choices.find(p=>!solvedIdSet.has(p.id))||choices[Math.floor(Math.random()*choices.length)];
  bankIndex=getFilteredBankProblems().indexOf(next);
  loadProblemIntoWorkspace(next);
}

export function stepContext(){
  if(!activeProblem)return '';
  return activeProblem.statement+'\n'+activeProblem.steps.map((step,i)=>step.label+' → '+(stepInputs[i]||'chưa nhập')).join('\n');
}

export function startLessonPractice(id:string):boolean {
  const example=applied.find(x=>x.lesson.id===id);
  if (!example) return false;
  activeCategory=example.template.category;
  activeDifficulty=example.template.difficulty;
  loadProblemIntoWorkspace(example.template.build('lab-'+id+'-'+Date.now()));
  return true;
}

// Một đề sinh lại với cùng dữ kiện chỉ cộng điểm thành tích một lần.
function completionKey(p:MathStepProblem):string {
  if(!p.isGenerated)return p.id;
  const text=p.title+'\n'+p.statement;
  let a=17,b=31;
  for(let i=0;i<text.length;i++){
    a=Math.imul(a^text.charCodeAt(i),16777619);
    b=Math.imul(b,31)+text.charCodeAt(i)|0;
  }
  return 'gen:'+(a>>>0).toString(36)+'-'+(b>>>0).toString(36);
}

function checkAllStepsCompleted(): void {
  if (!activeProblem || problemRecordedSolved) return;
  if (stepStates.length > 0 && stepStates.every((s) => s === 'ok')) {
    problemRecordedSolved = true;
    recordPractice(activeProblem, true, started, unlockedHintTier);
    if (solvedIdSet.has(completionKey(activeProblem))) return;
    stats.solvedCount += 1;
    stats.streak += 1;
    solvedIdSet.add(completionKey(activeProblem));
    saveSolverStats();
  }
}

export function initMathStepSolverBankPreload(onLoaded?: (count: number) => void): void {
  loadSolverStats();
  void preloadMathProblemsBank().then((cnt) => {
    const tabCountEl = document.getElementById('mm-solver-tab-count');
    if (tabCountEl && cnt > 0) {
      tabCountEl.textContent = `${cnt.toLocaleString('en-US')}+`;
    }
    if (cnt > 0 && !activeProblem) {
      const filtered = getFilteredBankProblems();
      if (filtered.length > 0) {
        bankIndex = 0;
        loadProblemIntoWorkspace(filtered[0]);
      }
    }
    if (onLoaded) onLoaded(cnt);
  });
}

export function renderMathStepSolver(host: HTMLElement): void {
  loadSolverStats();
  const bankTotal = getMathProblemsBankCount();
  const filtered = getFilteredBankProblems();
  const prob = ensureActiveProblem();
  const allSolved = stepStates.length > 0 && stepStates.every((s) => s === 'ok');

  const diffLabel =
    prob.difficulty === 'basic'
      ? 'Cơ Bản'
      : prob.difficulty === 'medium'
      ? 'Trung Bình'
      : 'Nâng Cao';
  const catLabel =
    STEP_SOLVER_CATEGORIES.find((c) => c.id === prob.category)?.label || prob.category;

  const sourceBadge = prob.isGenerated
    ? 'Đề tạo tại máy'
    : `KHO BÀI TẬP #${bankIndex + 1} / ${filtered.length.toLocaleString('en-US')}`;

  const stepsHtml = prob.steps
    .map((st, idx) => {
      const state = stepStates[idx] || 'idle';
      const val = stepInputs[idx] || '';
      const statusHtml =
        state === 'ok'
          ? `<span class="mm-ss-step-badge is-ok">Chính xác</span>`
          : state === 'err'
          ? `<span class="mm-ss-step-badge is-err">Chưa khớp</span>`
          : `<span class="mm-ss-step-badge">Chưa kiểm tra</span>`;
      const feedbackHtml =
        state === 'ok'
          ? `<div class="mm-ss-step-fb is-ok">${renderInlineMath(st.explain)}</div>`
          : state === 'err'
          ? `<div class="mm-ss-step-fb is-err">${esc(answerAdvice(val,st.numericValue))}</div>`
          : '';
      return `
        <div class="mm-ss-step-card is-${state}">
          <div class="mm-ss-step-head">
            <div class="mm-ss-step-lbl">${renderInlineMath(st.label)}</div>
            ${statusHtml}
          </div>
          <div class="mm-ss-step-input-row">
            <input
              type="text"
              class="mm-ss-input"
              data-ss-inp="${idx}"
              value="${esc(val)}"
              placeholder="${esc(st.placeholder)}"
              autocomplete="off"
            />
            <button type="button" class="mm-ss-check-btn" data-ss-check="${idx}">Kiểm Tra</button>
          </div>
          ${feedbackHtml}
        </div>
      `;
    })
    .join('');

  const hintsBodyHtml =
    unlockedHintTier === 0
      ? ''
      : `
        <div class="mm-ss-hints-stack">
          ${
            unlockedHintTier >= 1
              ? `<div class="mm-ss-hint-box tier-1">
                  <div class="mm-ss-hint-kicker">TẦNG 1 &bull; CÔNG THỨC &amp; ĐỊNH LÝ</div>
                  <div class="mm-ss-hint-body">${renderInlineMath(prob.hint1)}</div>
                </div>`
              : ''
          }
          ${
            unlockedHintTier >= 2
              ? `<div class="mm-ss-hint-box tier-2">
                  <div class="mm-ss-hint-kicker">TẦNG 2 &bull; BƯỚC BIẾN ĐỔI ĐẦU TIÊN</div>
                  <div class="mm-ss-hint-body">${renderInlineMath(prob.hint2)}</div>
                </div>`
              : ''
          }
          ${
            unlockedHintTier >= 3
              ? `<div class="mm-ss-hint-box tier-3">
                  <div class="mm-ss-hint-kicker">TẦNG 3 &bull; LỜI GIẢI ĐẦY ĐỦ &amp; ĐÁP ÁN TỪNG BƯỚC</div>
                  <div class="mm-ss-hint-body">${renderInlineMath(prob.hint3)}</div>
                  <div class="mm-ss-ans-chips">
                    ${prob.steps
                      .map(
                        (s, i) =>
                          `<span class="mm-ss-ans-chip">Bước ${i + 1}: <strong>${esc(s.expected)}</strong></span>`
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </div>
      `;

  host.innerHTML = `
    <div class="mm-card mm-ss-toolbar-card">
      <div class="mm-ss-stats-row">
        <span class="mm-ss-stat-pill is-bank">Kho sẵn: <strong>${bankTotal > 0 ? bankTotal.toLocaleString('en-US') : '...'} bài</strong> · Sinh đề tại máy</span>
        <span class="mm-ss-stat-pill is-ok">Đã giải: <strong>${stats.solvedCount}</strong> &bull; Chuỗi: <strong>${stats.streak}</strong></span>
      </div>
      <div class="mm-ss-filter-row">
        <select id="mm-ss-cat-select" class="mm-lesson-select mm-ss-select" aria-label="Chuyên đề bài toán">
          ${STEP_SOLVER_CATEGORIES.map(
            (c) =>
              `<option value="${c.id}" ${c.id === activeCategory ? 'selected' : ''}>${esc(c.label)}</option>`
          ).join('')}
        </select>
        <select id="mm-ss-diff-select" class="mm-lesson-select mm-ss-diff-select" aria-label="Mức độ">
          <option value="all" ${activeDifficulty === 'all' ? 'selected' : ''}>Mọi mức</option>
          <option value="basic" ${activeDifficulty === 'basic' ? 'selected' : ''}>Cơ bản</option>
          <option value="medium" ${activeDifficulty === 'medium' ? 'selected' : ''}>Trung bình</option>
          <option value="hard" ${activeDifficulty === 'hard' ? 'selected' : ''}>Nâng cao</option>
        </select>
      </div>
      <div class="mm-ss-nav-row">
        <button id="btn-mm-ss-prev" class="mm-nav-btn" type="button" title="Bài trước trong kho 4,197 bài">Bài Trước</button>
        <button id="btn-mm-ss-next" class="mm-nav-btn" type="button" title="Bài kế tiếp trong kho 4,197 bài">Bài Sau</button>
        <button id="btn-mm-ss-infinite" class="mm-ss-gen-btn" type="button" title="Sinh bài theo chuyên đề và độ khó đang chọn">Sinh đề mới</button>
      </div>
    </div>

    <div class="mm-card mm-ss-problem-card">
      <div class="mm-ss-meta-row">
        <span class="mm-ss-source-badge ${prob.isGenerated ? 'is-gen' : ''}">${esc(sourceBadge)}</span>
        <span class="mm-bank-cat-badge">${esc(catLabel)}</span>
        <span class="mm-diff-tag ${prob.difficulty === 'hard' ? 'advanced' : 'basic'}">${esc(diffLabel)}</span>
        ${solvedIdSet.has(completionKey(prob)) ? `<span class="mm-ss-step-badge is-ok" style="margin-left:auto;">Đã hoàn thành</span>` : ''}
      </div>

      <div class="mm-ss-title">${esc(prob.title)}</div>
      <div class="mm-ss-statement">${renderInlineMath(prob.statement)}</div>

      <div class="mm-ss-steps-list">${stepsHtml}</div>

      <div class="mm-ss-actions-bar">
        <button id="btn-mm-ss-check-all" class="mm-ss-primary-btn" type="button">Kiểm Tra Tất Cả</button>
        <button id="btn-mm-ss-next-quick" class="mm-nav-btn" type="button">${allSolved ? 'Làm Bài Mới Ngay' : 'Đổi Bài Khác'}</button>
      </div>

      ${
        allSolved
          ? `<div class="mm-ss-complete-banner">Xuất sắc! Bạn đã hoàn thành chính xác tất cả ${prob.steps.length} bước biến đổi. Bấm "Sinh đề mới" hoặc "Làm Bài Mới Ngay" để tiếp tục luyện phản xạ!</div>`
          : ''
      }

      <div class="mm-ss-hint-ladder">
        <div class="mm-ss-hint-header">
          <span class="mm-sec-title" style="margin:0;">THANG GỢI Ý 3 TẦNG (${unlockedHintTier}/3)</span>
          <div class="mm-ss-hint-btns">
            <button type="button" class="mm-btn-tiny ${unlockedHintTier >= 1 ? 'active' : ''}" data-ss-hint="1">1. Công Thức</button>
            <button type="button" class="mm-btn-tiny ${unlockedHintTier >= 2 ? 'active' : ''}" data-ss-hint="2">2. Bước Đầu</button>
            <button type="button" class="mm-btn-tiny ${unlockedHintTier >= 3 ? 'active' : ''}" data-ss-hint="3">3. Lời Giải Đầy Đủ</button>
          </div>
        </div>
        ${hintsBodyHtml}
      </div>
    </div>
  `;

  // Bind category & difficulty selects
  const catSel = host.querySelector('#mm-ss-cat-select') as HTMLSelectElement | null;
  catSel?.addEventListener('change', () => {
    activeCategory = (catSel.value as StepSolverCategory) || 'all';
    bankIndex = 0;
    const list = getFilteredBankProblems();
    if (list.length > 0) loadProblemIntoWorkspace(list[0]);
    else loadProblemIntoWorkspace(generateInfiniteMathProblem(activeCategory, activeDifficulty, seenGeneratedStatements));
    renderMathStepSolver(host);
  });

  const diffSel = host.querySelector('#mm-ss-diff-select') as HTMLSelectElement | null;
  diffSel?.addEventListener('change', () => {
    activeDifficulty = (diffSel.value as StepSolverDiff) || 'all';
    bankIndex = 0;
    const list = getFilteredBankProblems();
    if (list.length > 0) loadProblemIntoWorkspace(list[0]);
    else loadProblemIntoWorkspace(generateInfiniteMathProblem(activeCategory, activeDifficulty, seenGeneratedStatements));
    renderMathStepSolver(host);
  });

  // Bank prev / next
  const stepBank = (delta: number) => {
    const list = getFilteredBankProblems();
    if (list.length > 0) {
      bankIndex = (bankIndex + delta + list.length) % list.length;
      loadProblemIntoWorkspace(list[bankIndex]);
    } else {
      loadProblemIntoWorkspace(generateInfiniteMathProblem(activeCategory, activeDifficulty, seenGeneratedStatements));
    }
    renderMathStepSolver(host);
  };

  host.querySelector('#btn-mm-ss-prev')?.addEventListener('click', () => stepBank(-1));
  host.querySelector('#btn-mm-ss-next')?.addEventListener('click', () => stepBank(1));

  // Infinite 0ms generator
  const generateNew = () => {
    const gen = generateInfiniteMathProblem(activeCategory, activeDifficulty, seenGeneratedStatements);
    loadProblemIntoWorkspace(gen);
    renderMathStepSolver(host);
  };
  host.querySelector('#btn-mm-ss-infinite')?.addEventListener('click', generateNew);
  host.querySelector('#btn-mm-ss-next-quick')?.addEventListener('click', () => {
    if (prob.isGenerated) generateNew();
    else stepBank(1);
  });

  // Per-step inputs & checks
  const verifyStep = (idx: number, focusNext = false) => {
    if (!activeProblem || !activeProblem.steps[idx]) return;
    const ok = checkStepAnswer(activeProblem.steps[idx], stepInputs[idx] || '');
    stepStates[idx] = ok ? 'ok' : 'err';
    if (!ok) recordFailure(activeProblem);
    checkAllStepsCompleted();
    renderMathStepSolver(host);
    if (focusNext && ok && idx + 1 < activeProblem.steps.length) {
      const nextInp = host.querySelector<HTMLInputElement>(`[data-ss-inp="${idx + 1}"]`);
      nextInp?.focus();
    }
  };

  host.querySelectorAll<HTMLInputElement>('[data-ss-inp]').forEach((inp) => {
    const idx = Number(inp.dataset.ssInp);
    inp.addEventListener('input', () => {
      if (!Number.isNaN(idx)) {
        stepInputs[idx] = inp.value;
        stepStates[idx]='idle';
        const card=inp.closest('.mm-ss-step-card');
        card?.classList.remove('is-ok','is-err');
        card?.querySelector('.mm-ss-step-fb')?.remove();
        const badge=card?.querySelector('.mm-ss-step-badge');
        if (badge) {badge.className='mm-ss-step-badge';badge.textContent='Chưa kiểm tra';}
        host.querySelector('.mm-ss-complete-banner')?.remove();
      }
    });
    inp.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        verifyStep(idx, true);
      }
    });
  });

  host.querySelectorAll<HTMLButtonElement>('[data-ss-check]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.ssCheck);
      if (!Number.isNaN(idx)) verifyStep(idx, true);
    });
  });

  host.querySelector('#btn-mm-ss-check-all')?.addEventListener('click', () => {
    if (!activeProblem) return;
    let anyErr = false;
    activeProblem.steps.forEach((st, i) => {
      const ok = checkStepAnswer(st, stepInputs[i] || '');
      stepStates[i] = ok ? 'ok' : 'err';
      if (!ok) anyErr = true;
    });
    if (anyErr) recordFailure(activeProblem);
    checkAllStepsCompleted();
    renderMathStepSolver(host);
  });

  // 3-Tier Hint Ladder
  host.querySelectorAll<HTMLButtonElement>('[data-ss-hint]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tier = Number(btn.dataset.ssHint) || 1;
      unlockedHintTier = unlockedHintTier === tier ? tier - 1 : tier;
      renderMathStepSolver(host);
    });
  });
}
