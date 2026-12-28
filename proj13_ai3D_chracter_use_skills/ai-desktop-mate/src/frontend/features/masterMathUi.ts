/**
 * Master Math Studio UI Controller (Grades 1 - 12 + International Olympiad).
 * Manages Light/Dark themes, 3-Tier Grade selector, Branch/Difficulty filters,
 * 4-Subtab uncluttered left pane (with Step-by-Step Visual Proof Engine),
 * and lazy-initialized Three.js 3D Sandbox.
 * Strictly zero emojis.
 */

import '../styles/master-math-studio.css';
import '../styles/mathWorkbench.css';
import { showExplorer } from './mathCurriculum/formulaExplorer';
import { relationSource } from './mathCurriculum/school/sources';
import { createRecall } from './mathCurriculum/formulaRecall';
import { initLab } from './mathCurriculum/mathLab';
import { numericAnswer } from './mathCurriculum/expression';
import { masterMathModalHtml } from '../components/masterMathModal';
import {
  GRADE_BLUEPRINTS,
  IMO_SELF_STUDY_CYCLE,
  MASTER_MATH_LESSONS,
  MATH_ROADMAP_TRACKS,
  MATH_TOPIC_FILTERS,
  OLYMPIAD_PROBLEM_BANK,
  PROBLEM_CATEGORY_LABELS,
  getLessonFormulaCount,
  getLessonFormulaSheet,
  getRoadmapTrackMilestoneIds,
  getTopicFilterLabel,
  getTotalFormulaCount,
  lessonMatchesTopic,
  resolveLessonPitfalls,
  resolveSubFormulaProof,
  resolveSubFormulaSim,
  type MathExamProblem,
  type MathProblemCategory,
  type MathProblemLevel,
  type MathRoadmapTrackId,
  type ResolvedFormulaSim,
  type MathBranch,
  type MathCameraPreset,
  type MathDifficulty,
  type MathGrade,
  type MathLessonItem,
  type MathLevelTier,
  type MathTopicId,
} from './masterMathCurriculum';
import { renderInlineMath, renderMathTeX } from './mathCurriculum/mathRender';
import {
  initMathStepSolverBankPreload, startLessonPractice, repeatTopic, stepContext,
  renderMathStepSolver,
} from './mathCurriculum/mathStepSolverUi';
import {
  MasterMathSandbox3D,
  getSandboxDimensionSpec,
  type SandboxRenderResult,
  type SandboxTheme,
} from './masterMathSandbox';
import {
  GRAPH_CATEGORIES,
  MasterMathGraph3D,
  type GraphSearchMatch,
} from './masterMathGraph3d';
import {
  MasterMathLearningMap2D,
  filterMathLearningLessons,
  getGraphCategoryCounts,
  getLessonLearningChain,
  pickNextRecommendedLesson,
  type MathGraphStatusFilter,
  type MathGraphTierFilter,
  type MathGraphViewMode,
} from './masterMathLearningMap2d';
import { fireAnimationTrigger } from '../../core/animationBinder';

let recall:ReturnType<typeof createRecall>;
function practiceFormula(lesson:MathLessonItem,idx:number){
  setLeftSubTab('examples');
  setExamplesMode('local');
  const area=document.getElementById('mm-recall')!;
  area.hidden=false;
  recall(lesson,idx);
  area.scrollIntoView({block:'nearest'});
}
let studioLab:ReturnType<typeof initLab>|undefined;

export interface MasterMathUiDeps {
  mathAi:()=>{apiKey:string;model:string;local:boolean;ollama:string};
  closeOthers: () => void;
  syncHitboxToRust: (force: boolean) => void;
  speakMessage: (msg: string) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  makeDialogDraggable: (el: HTMLElement | null, handleSelector: string, onSync: (force: boolean) => void, opts?: any) => void;
}

type BranchFilter = 'all' | MathBranch;
type DifficultyFilter = 'all' | MathDifficulty;
type LeftSubTab = 'lab' | 'formula' | 'proof' | 'examples' | 'catalog' | 'roadmap';

const THEME_STORAGE_KEY = 'mate_mm_theme';
const PROGRESS_STORAGE_KEY = 'mate_mm_imo_progress_v1';
const PRACTICE_SCORE_KEY = 'mate_mm_practice_score_v1';
const completedLessonIds = new Set<string>();
const practiceStatusMap = new Map<string, 'correct' | 'review'>();

function loadPracticeScores(): void {
  try {
    const raw = localStorage.getItem(PRACTICE_SCORE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object') {
      practiceStatusMap.clear();
      Object.entries(obj).forEach(([k, v]) => {
        if (v === 'correct' || v === 'review') practiceStatusMap.set(k, v);
      });
    }
  } catch {
    // ignore storage errors
  }
}

function setPracticeStatus(lessonId: string, status: 'correct' | 'review'): void {
  practiceStatusMap.set(lessonId, status);
  try {
    const out: Record<string, string> = {};
    practiceStatusMap.forEach((v, k) => {
      out[k] = v;
    });
    localStorage.setItem(PRACTICE_SCORE_KEY, JSON.stringify(out));
  } catch {
    // ignore storage errors
  }
  if (status === 'correct' && !completedLessonIds.has(lessonId)) {
    completedLessonIds.add(lessonId);
    saveImoProgress();
    syncMarkDoneBtn();
    renderRoadmapPane();
  }
  renderLessonContent();
}

function exportFormulaSheetPdf(): void {
  const scopeLessons =
    activeTopic !== 'all' ? getFilteredLessonsForGrade() : [activeLesson];
  const docTitle =
    activeTopic !== 'all'
      ? `Bảng Công Thức Master Math — ${getTopicFilterLabel(activeTopic)}`
      : `Bảng Công Thức Master Math — Lớp ${activeLesson.grade}: ${activeLesson.title}`;
  const sectionsHtml = scopeLessons
    .map((lsn) => {
      const sheet = getLessonFormulaSheet(lsn);
      const rows = sheet
        .map((e, i) => {
          const pr = resolveSubFormulaProof(lsn, e);
          return `
            <div class="f-row">
              <div class="f-name">${i + 1}. ${escapeHtml(e.name)}</div>
              <div class="f-math">${renderMathTeX(e.tex)}</div>
              ${e.note?'<div>'+renderInlineMath(e.note)+'</div>':''}
              ${[pr,...(pr.alternatives??[])].map(p=>`<div class="f-proof">${proofContent(p)}</div>`).join("")}
            </div>
          `;
        })
        .join('');
      return `
        <section class="lesson-sec">
          <h2>[Lớp ${lsn.grade}] ${escapeHtml(lsn.title)}</h2>
          <div class="main-f">${renderMathTeX(lsn.formulaTeX)}</div>
          ${rows}
        </section>
      `;
    })
    .join('');

  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(docTitle)}</title>
  <style>
    body{font-family:Segoe UI,Arial,sans-serif;color:#0f172a;margin:20px 28px;line-height:1.5;}
    h1{font-size:20px;border-bottom:2px solid #2563eb;padding-bottom:6px;margin-bottom:14px;}
    h2{font-size:15px;color:#1d4ed8;margin:16px 0 6px;}
    .main-f{font-size:16px;font-weight:700;padding:8px 12px;background:#eff6ff;border-left:4px solid #2563eb;margin-bottom:8px;}
    .f-row{padding:6px 10px;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:6px;page-break-inside:avoid;}
    .f-name{font-weight:700;font-size:13px;}
    .f-math{font-size:14px;margin:3px 0;color:#0f172a;}
    .f-proof{font-size:12px;color:#475569;}
    .mm-frac{display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;margin:0 2px;font-size:0.9em;}
    .mm-frac>span:first-child{border-bottom:1px solid #0f172a;padding:0 3px;}
  </style></head><body>
  <h1>${escapeHtml(docTitle)}</h1>
  ${sectionsHtml}
  </body></html>`;

  const existingFrame = document.getElementById('mm-print-iframe');
  if (existingFrame) existingFrame.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'mm-print-iframe';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (frameDoc) {
    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();
    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // ignore headless print restrictions
      }
    };
    setTimeout(triggerPrint, 60);
  }
}

function loadImoProgress(): void {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      completedLessonIds.clear();
      arr.forEach((id) => {
        if (typeof id === 'string') completedLessonIds.add(id);
      });
    }
  } catch {
    // ignore invalid localStorage data
  }
}

function saveImoProgress(): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(Array.from(completedLessonIds)));
  } catch {
    // ignore quota errors
  }
}

function toggleLessonCompleted(lessonId: string): void {
  if (completedLessonIds.has(lessonId)) {
    completedLessonIds.delete(lessonId);
  } else {
    completedLessonIds.add(lessonId);
  }
  saveImoProgress();
  syncMarkDoneBtn();
  renderRoadmapPane();
}

function syncMarkDoneBtn(): void {
  const btn = document.getElementById('btn-mm-mark-done');
  if (!btn) return;
  const done = completedLessonIds.has(activeLesson.id);
  btn.classList.toggle('done', done);
  btn.textContent = done ? 'Đã Hiểu (Tích Xong)' : 'Đánh dấu đã hiểu';
}

let depsRef: MasterMathUiDeps | null = null;
let initialized = false;
let sandbox3d: MasterMathSandbox3D | null = null;
let resizeObserver: ResizeObserver | null = null;

let activeTier: MathLevelTier = 'middle';
let activeGrade: MathGrade = 8;
let activeTopic: MathTopicId = 'all';
let activeBranch: BranchFilter = 'all';
let activeDifficulty: DifficultyFilter = 'all';
let activeSubTab: LeftSubTab = 'formula';
let activeCamera: MathCameraPreset = '3d';
let activeTheme: SandboxTheme = 'light';
let searchQuery = '';
let autoRotateOn = false;
let isExpanded = false;
let isMinimized = false;
let savedModalBox: { left: string; top: string; width: string; height: string } | null = null;

let activeLesson: MathLessonItem =
  MASTER_MATH_LESSONS.find((x) => x.grade === 8) || MASTER_MATH_LESSONS[0];
let currentParams: Record<string, number> = {};
let lastResult: SandboxRenderResult = { headline: '', detail: '' };

let animRafId: number | null = null;
let animPhase = 0;
let activeProofStep = 0;
let proofPlayTimerId: number | null = null;
let activeSubFormulaSim: { idx: number; name: string; sim: ResolvedFormulaSim } | null = null;
let activeSheetLevelFilter: DifficultyFilter = 'all';
let activeRoadmapTrack: MathRoadmapTrackId = 'imo';

function copyTexToClipboard(tex: string, triggerBtn: HTMLElement | null): void {
  const showDone = () => {
    if (!triggerBtn) return;
    const prevHtml = triggerBtn.innerHTML;
    triggerBtn.classList.add('copied');
    triggerBtn.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg><span>Đã chép</span>`;
    window.setTimeout(() => {
      triggerBtn.classList.remove('copied');
      triggerBtn.innerHTML = prevHtml;
    }, 1200);
  };
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(tex).then(showDone).catch(showDone);
  } else {
    showDone();
  }
}

function getActiveSimSpec(): ResolvedFormulaSim {
  if (activeSubFormulaSim) return activeSubFormulaSim.sim;
  return {
    sandboxKind: activeLesson.sandboxKind,
    sandboxVariant: activeLesson.sandboxVariant,
    defaultCamera: activeLesson.defaultCamera || '3d',
    params: activeLesson.params,
    preset: {},
    sandboxHint: activeLesson.sandboxHint,
  };
}

function syncActiveSimBanner(): void {
  const banner = document.getElementById('mm-active-sim-banner');
  const label = document.getElementById('mm-active-sim-label');
  if (banner && label) {
    if (activeSubFormulaSim) {

      banner.style.display = 'flex';
      label.textContent = activeSubFormulaSim.name;
    } else {
      banner.style.display = 'none';
      label.textContent = '--';
    }
  }
  const sheetList = document.getElementById('mm-formula-sheet-list');
  if (sheetList) {
    sheetList.querySelectorAll<HTMLElement>('[data-mm-sheet-idx]').forEach((item) => {
      const idx = Number(item.dataset.mmSheetIdx);
      item.classList.toggle('active', activeSubFormulaSim !== null && activeSubFormulaSim.idx === idx);
    });
  }
}

function syncDimBadgeAndCamera(applyCamera = false): void {
  const spec = getActiveSimSpec();
  const dim = getSandboxDimensionSpec(spec.sandboxKind, spec.sandboxVariant, currentParams);
  const badge = document.getElementById('mm-dim-badge');
  if (badge) {
    badge.textContent = dim.badgeText;
    badge.classList.toggle('mode-2d', dim.is2D);
    badge.classList.toggle('mode-3d', !dim.is2D);
  }
  if (applyCamera) {
    if (dim.is2D && autoRotateOn) {
      autoRotateOn = false;
      document.getElementById('btn-mm-autorotate')?.classList.remove('active');
      sandbox3d?.setAutoRotate(false);
    }
    setCameraPreset(dim.recommendedCamera);
  }
}

function clearSubFormulaSim(restoreScene = true): void {
  const hadSubSim = activeSubFormulaSim !== null;
  activeSubFormulaSim = null;
  syncActiveSimBanner();
  if (restoreScene && hadSubSim) {
    stopSandboxAnimation();
    resetParamsForLesson(activeLesson);
    const hintEl = document.getElementById('mm-sandbox-hint');
    if (hintEl) hintEl.textContent = activeLesson.sandboxHint;
    renderParamSliders();
    syncDimBadgeAndCamera(true);
    redrawSandbox();
  }
}

function getModal(): HTMLElement | null {
  return document.getElementById('master-math-modal');
}

export function isMasterMathModalOpen(): boolean {
  const modal = getModal();
  if (!modal) return false;
  return !modal.classList.contains('hidden') && modal.style.display !== 'none';
}

export function getMasterMathHitboxRects(): Array<{ x: number; y: number; w: number; h: number }> {
  const modal = getModal();
  if (!modal || !isMasterMathModalOpen()) return [];
  const r = modal.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return [];
  return [
    {
      x: Math.round(r.left),
      y: Math.round(r.top),
      w: Math.round(r.width),
      h: Math.round(r.height),
    },
  ];
}

function positionModalInitially(modal: HTMLElement): void {
  if (modal.dataset.positioned === '1') return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(1280, vw - 24);
  const h = Math.min(820, vh - 24);
  const left = Math.max(12, Math.round((vw - w) * 0.5));
  const top = Math.max(10, Math.round((vh - h) * 0.45));
  modal.style.left = `${left}px`;
  modal.style.top = `${top}px`;
  modal.dataset.positioned = '1';
}

function toggleMinimizedMode(force?: boolean): void {
  const modal = getModal();
  if (!modal) return;
  const wantMin = force !== undefined ? force : !isMinimized;
  if (wantMin === isMinimized) return;

  if (wantMin) {
    if (isExpanded) {
      isExpanded = false;
      modal.classList.remove('mm-expanded');
      document.getElementById('btn-mm-expand')?.classList.remove('active');
      const expLbl = document.getElementById('mm-expand-label');
      if (expLbl) expLbl.textContent = 'Phóng To';
    } else if (!savedModalBox) {
      savedModalBox = {
        left: modal.style.left,
        top: modal.style.top,
        width: modal.style.width,
        height: modal.style.height,
      };
    }
    isMinimized = true;
    modal.classList.add('mm-minimized');
    modal.style.height = 'auto';
    modal.style.width = '';
  } else {
    isMinimized = false;
    modal.classList.remove('mm-minimized');
    if (savedModalBox) {
      modal.style.width = savedModalBox.width;
      modal.style.height = savedModalBox.height;
      savedModalBox = null;
    } else {
      modal.style.height = '';
      modal.style.width = '';
    }
  }

  const minBtn = document.getElementById('btn-mm-minimize');
  const minLbl = document.getElementById('mm-minimize-label');
  minBtn?.classList.toggle('active', wantMin);
  if (minLbl) minLbl.textContent = wantMin ? 'Mở Rộng' : 'Thu Gọn';

  requestAnimationFrame(() => {
    if (!wantMin) sandbox3d?.resize();
    depsRef?.syncHitboxToRust(true);
  });
}

function toggleExpandedMode(force?: boolean): void {
  const modal = getModal();
  if (!modal) return;
  if (isMinimized) {
    toggleMinimizedMode(false);
  }
  const wantExpand = force !== undefined ? force : !isExpanded;
  isExpanded = wantExpand;

  if (wantExpand) {
    savedModalBox = {
      left: modal.style.left,
      top: modal.style.top,
      width: modal.style.width,
      height: modal.style.height,
    };
    modal.classList.add('mm-expanded');
    modal.style.left = '8px';
    modal.style.top = '8px';
    modal.style.width = '';
    modal.style.height = '';
  } else {
    modal.classList.remove('mm-expanded');
    if (savedModalBox) {
      modal.style.left = savedModalBox.left;
      modal.style.top = savedModalBox.top;
      modal.style.width = savedModalBox.width;
      modal.style.height = savedModalBox.height;
      savedModalBox = null;
    } else {
      delete modal.dataset.positioned;
      positionModalInitially(modal);
    }
  }

  const btn = document.getElementById('btn-mm-expand');
  const lbl = document.getElementById('mm-expand-label');
  btn?.classList.toggle('active', wantExpand);
  if (lbl) lbl.textContent = wantExpand ? 'Thu Nhỏ' : 'Phóng To';

  requestAnimationFrame(() => {
    sandbox3d?.resize();
    depsRef?.syncHitboxToRust(true);
  });
}

function proofContent(path: import('./mathCurriculum/theoremProofs').ProofPath):string {
  const method='<div class="mm-sheet-proof-method">'+renderInlineMath(path.method)+'</div>';
  const premise=path.requires?'<div class="mm-proof-prereq"><strong>Điều kiện và kiến thức dùng</strong>'+renderInlineMath(path.requires)+'</div>':'';
  const steps=path.steps.map((step,i)=>'<div class="mm-sheet-proof-step"><strong>'+(i+1)+'.</strong> '+renderInlineMath(step)+'</div>').join('');
  const ref=path.reference?'<div class="mm-proof-ref">'+escapeHtml(path.reference)+'</div>':'';
  return method+premise+steps+ref;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureSandbox3d(): MasterMathSandbox3D | null {
  if (sandbox3d) return sandbox3d;
  const canvas = document.getElementById('mm-sandbox-canvas') as HTMLCanvasElement | null;
  if (!canvas) return null;
  sandbox3d = new MasterMathSandbox3D(canvas);
  sandbox3d.onLabDrag=(...args)=>studioLab?.dragPoint(...args);
  sandbox3d.setTheme(activeTheme);
  sandbox3d.setAutoRotate(autoRotateOn);
  sandbox3d.setCameraPreset(activeCamera);

  if (typeof ResizeObserver !== 'undefined' && !resizeObserver) {
    resizeObserver = new ResizeObserver(() => {
      if (isMasterMathModalOpen()) sandbox3d?.resize();
    });
    resizeObserver.observe(canvas);
  }
  return sandbox3d;
}

function applyTheme(theme: SandboxTheme): void {
  activeTheme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage quota errors
  }
  const modal = getModal();
  if (modal) {
    modal.classList.toggle('mm-theme-light', theme === 'light');
    modal.classList.toggle('mm-theme-dark', theme === 'dark');
  }
  const lbl = document.getElementById('mm-theme-label');
  if (lbl) lbl.textContent = theme === 'light' ? 'Nền Tối' : 'Nền Sáng';
  sandbox3d?.setTheme(theme);
  graph3d?.setTheme(theme);
}

function stopSandboxAnimation(): void {
  if (animRafId !== null) {
    cancelAnimationFrame(animRafId);
    animRafId = null;
  }
  const lbl = document.getElementById('mm-animate-label');
  const btn = document.getElementById('btn-mm-animate');
  if (lbl) lbl.textContent = 'Phát';
  btn?.classList.remove('active');
}

function toggleSandboxAnimation(): void {
  if (animRafId !== null) {
    stopSandboxAnimation();
    return;
  }
  const spec = getActiveSimSpec();
  const ANIM_PRIORITY_KEYS = new Set([
    'flipCopy',
    'foldPct',
    'fold',
    'cutSlide',
    'tearPct',
    'unfold',
    'explode',
    'morph',
    'mergePct',
    'progress',
  ]);
  const firstParam =
    spec.params.find((p) => ANIM_PRIORITY_KEYS.has(p.key) && p.max > p.min) ||
    spec.params.find((p) => p.max > p.min) ||
    spec.params[0];
  if (!firstParam) return;

  const lbl = document.getElementById('mm-animate-label');
  const btn = document.getElementById('btn-mm-animate');
  if (lbl) lbl.textContent = 'Dừng';
  btn?.classList.add('active');

  let lastTs = performance.now();
  const tick = (now: number) => {
    if (!isMasterMathModalOpen()) {
      stopSandboxAnimation();
      return;
    }
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    animPhase += dt * 1.35;

    if (spec.sandboxKind === 'motion_3d') {
      const nextProg = ((currentParams.progress ?? 0) + dt * 36) % 105;
      currentParams.progress = Math.min(100, Math.round(nextProg));
      syncSliderDomValues();
    } else if (firstParam.min !== firstParam.max) {
      const mid = (firstParam.min + firstParam.max) * 0.5;
      const amp = (firstParam.max - firstParam.min) * 0.45;
      const raw = mid + Math.sin(animPhase) * amp;
      const snapped =
        Math.round((raw - firstParam.min) / firstParam.step) * firstParam.step + firstParam.min;
      if(currentParams[firstParam.key]===Number(snapped.toFixed(4))){
        animRafId=requestAnimationFrame(tick);return;
      }
      currentParams[firstParam.key] = Number(snapped.toFixed(4));
      syncSliderDomValues();
    }

    redrawSandbox();
    animRafId = requestAnimationFrame(tick);
  };
  animRafId = requestAnimationFrame(tick);
}

function resetParamsForLesson(lesson: MathLessonItem, preset?: Record<string, number>): void {
  currentParams = {};
  if(preset && lesson.exampleModel){
    const original=lesson.exampleModel;
    activeSubFormulaSim={idx:-2,name:'Dữ kiện của ví dụ',sim:{
      sandboxKind:original.sandboxKind,sandboxVariant:original.sandboxVariant,
      defaultCamera:original.defaultCamera??'3d',params:original.params,preset,sandboxHint:original.sandboxHint,
    }};
    lesson=original;
    syncActiveSimBanner();
  }
  for (const p of lesson.params) {
    currentParams[p.key] = preset && preset[p.key] !== undefined ? preset[p.key] : p.defaultValue;
  }
}

function getFilteredLessonsForGrade(): MathLessonItem[] {
  const matched = MASTER_MATH_LESSONS.filter((item) => {
    if (activeTopic !== 'all') {
      if (!lessonMatchesTopic(item, activeTopic)) return false;
    } else if (item.grade !== activeGrade) {
      return false;
    }
    if (activeBranch !== 'all' && item.branch !== activeBranch) return false;
    if (activeDifficulty !== 'all' && item.difficulty !== activeDifficulty) return false;
    return true;
  });
  return activeTopic !== 'all' ? matched.sort((a, b) => a.grade - b.grade) : matched;
}

function getCatalogSearchLessons(): MathLessonItem[] {
  const q = searchQuery.trim().toLowerCase();
  const matched = MASTER_MATH_LESSONS.filter((item) => {
    if (activeTopic !== 'all' && !lessonMatchesTopic(item, activeTopic)) return false;
    if (activeBranch !== 'all' && item.branch !== activeBranch) return false;
    if (activeDifficulty !== 'all' && item.difficulty !== activeDifficulty) return false;
    if (!q) return activeTopic !== 'all' ? true : item.grade === activeGrade;
    const sheetText = getLessonFormulaSheet(item)
      .map((entry) => `${entry.name} ${entry.tex} ${entry.note || ''}`)
      .join(' ');
    const hay = `${item.title} ${item.branchSubLabel} lop ${item.grade} ${item.difficulty} ${item.formulaTeX} ${sheetText}`.toLowerCase();
    return hay.includes(q);
  });
  return activeTopic !== 'all' ? matched.sort((a, b) => a.grade - b.grade) : matched;
}

function diffLabel(diff: MathDifficulty): string {
  if (diff === 'olympiad') return 'HSG Quốc Tế';
  if (diff === 'advanced') return 'Nâng Cao';
  return 'Cơ Bản';
}

function syncTierAndGrades(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-mm-tier]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mmTier === activeTier);
  });

  const strip = document.getElementById('mm-grade-strip');
  if (!strip) return;
  const tierGrades = GRADE_BLUEPRINTS.filter((b) => b.tier === activeTier).map((b) => b.grade);
  strip.innerHTML = tierGrades
    .map(
      (g) =>
        `<button class="mm-grade-pill${g === activeGrade ? ' active' : ''}" type="button" data-mm-grade="${g}">Lớp ${g}</button>`
    )
    .join('');

  strip.querySelectorAll<HTMLButtonElement>('[data-mm-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = Number(btn.dataset.mmGrade) as MathGrade;
      if (g >= 1 && g <= 12) {
        activeTopic = 'all';
        activeGrade = g;
        syncTierAndGrades();
        syncTopicUi();
        pickFirstMatchingLesson();
      }
    });
  });
}

function renderTopicStrip(): void {
  const host = document.getElementById('mm-topic-strip');
  if (!host) return;
  host.innerHTML = MATH_TOPIC_FILTERS.map((f) => {
    const count =
      f.id === 'all'
        ? MASTER_MATH_LESSONS.length
        : MASTER_MATH_LESSONS.filter((item) => lessonMatchesTopic(item, f.id)).length;
    const badge = f.id === 'all' ? '' : `<span class="mm-topic-count">${count}</span>`;
    return `<button class="mm-topic-pill ${f.group}${f.id === activeTopic ? ' active' : ''}" type="button" data-mm-topic="${f.id}">${escapeHtml(f.label)}${badge}</button>`;
  }).join('');

  host.querySelectorAll<HTMLButtonElement>('[data-mm-topic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = (btn.dataset.mmTopic as MathTopicId) || 'all';
      activeTopic = id;
      if (id !== 'all') {
        activeBranch = 'all';
        activeDifficulty = 'all';
        syncFilterButtons();
      }
      syncTopicUi();
      pickFirstMatchingLesson();
      renderCatalogPane();
    });
  });
}

function syncActiveFilterBadge(): void {
  let activeCount = 0;
  if (activeBranch !== 'all') activeCount++;
  if (activeDifficulty !== 'all') activeCount++;
  if (activeTopic !== 'all') activeCount++;
  const badge = document.getElementById('mm-filters-active-badge');
  const toggleBtn = document.getElementById('btn-mm-toggle-filters');
  if (badge) {
    badge.style.display = activeCount > 0 ? 'inline-flex' : 'none';
    badge.textContent = String(activeCount);
  }
  if (toggleBtn) {
    toggleBtn.classList.toggle('has-active-filters', activeCount > 0);
  }
}

function syncTopicUi(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-mm-topic]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mmTopic === activeTopic);
  });

  const tierRow = document.getElementById('mm-tier-grade-row');
  if (tierRow) {
    tierRow.classList.toggle('mm-dimmed', activeTopic !== 'all');
  }

  const banner = document.getElementById('mm-topic-banner');
  const bannerTxt = document.getElementById('mm-topic-banner-text');
  if (banner && bannerTxt) {
    if (activeTopic !== 'all') {
      const list = getFilteredLessonsForGrade();
      const ctTotal = getTotalFormulaCount(list);
      banner.style.display = 'flex';
      bannerTxt.textContent = `Đang lọc xuyên 12 lớp: ${getTopicFilterLabel(activeTopic)} (${list.length} chuyên đề • ${ctTotal} công thức)`;
    } else {
      banner.style.display = 'none';
      bannerTxt.textContent = '';
    }
  }
  syncActiveFilterBadge();
}

function syncFilterButtons(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-mm-branch]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mmBranch === activeBranch);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-mm-diff]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mmDiff === activeDifficulty);
  });
  syncActiveFilterBadge();
}

function setLeftSubTab(tab: LeftSubTab): void {
  if(activeSubTab==='lab'&&tab!=='lab')studioLab?.stop();
  if(tab!=='lab'&&activeSubFormulaSim?.idx===-1)clearSubFormulaSim();
  if(tab==='lab'&&activeSubTab!=='lab')studioLab?.resume();
  activeSubTab = tab;
  document.querySelectorAll<HTMLButtonElement>('[data-mm-subtab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mmSubtab === tab);
    btn.setAttribute('aria-selected', String(btn.dataset.mmSubtab===tab));
  });
  const panes: Record<LeftSubTab, string> = {
    lab:'mm-pane-lab',
    formula: 'mm-pane-formula',
    proof: 'mm-pane-proof',
    examples: 'mm-pane-examples',
    catalog: 'mm-pane-catalog',
    roadmap: 'mm-pane-roadmap',
  };
  (Object.keys(panes) as LeftSubTab[]).forEach((k) => {
    const el = document.getElementById(panes[k]);
    if (el) el.style.display = k === tab ? 'flex' : 'none';
  });
  if (tab === 'roadmap') {
    renderRoadmapPane();
  } else if (tab === 'proof' && activeSubFormulaSim !== null) {
    applyProofStep(activeProofStep, true);
  } else if (tab === 'examples' && activeExamplesMode === 'bank') {
    renderProblemBankAll();
  }
}

function setCameraPreset(cam: MathCameraPreset): void {
  activeCamera = cam;
  document.querySelectorAll<HTMLButtonElement>('[data-mm-cam]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mmCam === cam);
  });
  sandbox3d?.setCameraPreset(cam);
}

function pickFirstMatchingLesson(): void {
  let list = getFilteredLessonsForGrade();
  if (list.length === 0) {
    activeBranch = 'all';
    activeDifficulty = 'all';
    syncFilterButtons();
    list = getFilteredLessonsForGrade();
  }
  if (list.length > 0) {
    selectLesson(list[0]);
  }
}

function renderLessonPicker(): void {
  const select = document.getElementById('mm-lesson-select') as HTMLSelectElement | null;
  const counter = document.getElementById('mm-lesson-counter');
  const list = getFilteredLessonsForGrade();

  if (select) {
    select.innerHTML = list
      .map((item) => {
        const bText = item.branch === 'algebra' ? 'Đại số' : 'Hình học';
        const dText = diffLabel(item.difficulty);
        const prefix =
          activeTopic !== 'all' ? `Lớp ${item.grade} &bull; ${dText}` : `${bText} &bull; ${dText}`;
        return `<option value="${item.id}"${item.id === activeLesson.id ? ' selected' : ''} title="${prefix}">${escapeHtml(item.title)}</option>`;
      })
      .join('');
  }
  const idx = Math.max(0, list.findIndex((x) => x.id === activeLesson.id));
  if (counter) {
    counter.textContent = `${list.length > 0 ? idx + 1 : 0} / ${list.length}`;
  }
}

function jumpToLessonById(lessonId: string): void {
  const found = MASTER_MATH_LESSONS.find((x) => x.id === lessonId);
  if (!found) return;
  activeTopic = 'all';
  activeBranch = 'all';
  activeDifficulty = 'all';
  const bpFound = GRADE_BLUEPRINTS.find((b) => b.grade === found.grade);
  if (bpFound) activeTier = bpFound.tier;
  activeGrade = found.grade;
  syncTierAndGrades();
  syncTopicUi();
  syncFilterButtons();
  selectLesson(found);
  setLeftSubTab('formula');
}

function jumpToLessonFormula(lessonId: string, formulaIdx: number): void {
  const found = MASTER_MATH_LESSONS.find((x) => x.id === lessonId);
  if (!found) return;
  jumpToLessonById(lessonId);
  const entries = getLessonFormulaSheet(found);
  const entry = entries[formulaIdx];
  if (!entry) return;
  stopSandboxAnimation();
  stopProofPlayback();
  const sim = resolveSubFormulaSim(found, entry, formulaIdx);
  activeSubFormulaSim = { idx: formulaIdx, name: entry.name, sim };
  currentParams = {};
  for (const p of sim.params) {
    currentParams[p.key] = sim.preset[p.key] !== undefined ? sim.preset[p.key] : p.defaultValue;
  }
  const hintEl = document.getElementById('mm-sandbox-hint');
  if (hintEl) hintEl.textContent = sim.sandboxHint;
  syncActiveSimBanner();
  renderParamSliders();
  syncDimBadgeAndCamera(true);
  redrawSandbox();
  requestAnimationFrame(() => {
    const targetItem = document.querySelector<HTMLElement>(`[data-mm-sheet-idx="${formulaIdx}"]`);
    targetItem?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

function renderRoadmapPane(): void {
  const summaryEl = document.getElementById('mm-roadmap-summary');
  const cycleEl = document.getElementById('mm-roadmap-cycle');
  const stagesEl = document.getElementById('mm-roadmap-stages');
  if (!summaryEl || !cycleEl || !stagesEl) return;

  const track = MATH_ROADMAP_TRACKS[activeRoadmapTrack] || MATH_ROADMAP_TRACKS.imo;
  const allIds = getRoadmapTrackMilestoneIds(track.id);
  const doneCount = allIds.filter((id) => completedLessonIds.has(id)).length;
  const pct = Math.round((doneCount / Math.max(1, allIds.length)) * 100);
  const nextId = allIds.find((id) => !completedLessonIds.has(id)) || allIds[0];
  const nextLesson = MASTER_MATH_LESSONS.find((x) => x.id === nextId);

  const trackBtnsHtml = (Object.keys(MATH_ROADMAP_TRACKS) as MathRoadmapTrackId[])
    .map((tid) => {
      const tSpec = MATH_ROADMAP_TRACKS[tid];
      const act = tid === track.id ? ' active' : '';
      return `<button class="mm-rm-track-btn${act}" type="button" data-mm-rm-track="${tid}">${escapeHtml(tSpec.label)}</button>`;
    })
    .join('');

  summaryEl.innerHTML = `
    <div class="mm-rm-track-bar" role="tablist" aria-label="Chọn lộ trình học">${trackBtnsHtml}</div>
    <div class="mm-rm-sum-top">
      <div>
        <div class="mm-sec-title">${escapeHtml(track.headline)}</div>
        <div class="mm-rm-sum-stats">Hoàn thành <strong>${doneCount} / ${allIds.length}</strong> cột mốc cốt lõi (${pct}%) &bull; ${escapeHtml(track.subtitle)}</div>
      </div>
      <button id="btn-mm-roadmap-next" class="mm-btn-accent" type="button">Học Bài Tiếp Theo</button>
    </div>
    <div class="mm-rm-bar-track"><div class="mm-rm-bar-fill" style="width:${pct}%"></div></div>
    ${nextLesson ? `<div class="mm-rm-next-note">Đề xuất tiếp theo: <strong>Lớp ${nextLesson.grade} &bull; ${escapeHtml(nextLesson.title)}</strong></div>` : ''}
  `;

  summaryEl.querySelectorAll<HTMLButtonElement>('[data-mm-rm-track]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.mmRmTrack as MathRoadmapTrackId | undefined;
      if (tid && MATH_ROADMAP_TRACKS[tid]) {
        activeRoadmapTrack = tid;
        renderRoadmapPane();
      }
    });
  });

  document.getElementById('btn-mm-roadmap-next')?.addEventListener('click', () => {
    if (nextId) jumpToLessonById(nextId);
  });

  cycleEl.innerHTML = `
    <div class="mm-sec-title">QUY TRÌNH TỰ HỌC 4 BƯỚC (30 PHÚT / BÀI ĐỂ HIỂU SÂU KHÔNG CẦN HỌC VẸT)</div>
    <div class="mm-rm-cycle-grid">
      ${IMO_SELF_STUDY_CYCLE.map(
        (st) => `
        <div class="mm-rm-cycle-item">
          <div class="mm-rm-cycle-head"><span class="mm-rm-cycle-num">${st.stepNum}</span><span>${escapeHtml(st.title)}</span></div>
          <div class="mm-rm-cycle-desc">${escapeHtml(st.action)}</div>
        </div>
      `
      ).join('')}
    </div>
  `;

  stagesEl.innerHTML = track.stages.map((stage) => {
    const stDone = stage.milestoneLessonIds.filter((id) => completedLessonIds.has(id)).length;
    const stTotal = stage.milestoneLessonIds.length;
    const itemsHtml = stage.milestoneLessonIds
      .map((lid) => {
        const lsn = MASTER_MATH_LESSONS.find((x) => x.id === lid);
        if (!lsn) return '';
        const isDone = completedLessonIds.has(lid);
        const isCur = activeLesson.id === lid;
        const lsnDim = getSandboxDimensionSpec(lsn.sandboxKind, lsn.sandboxVariant);
        return `
          <div class="mm-rm-milestone-item${isDone ? ' done' : ''}${isCur ? ' current' : ''}">
            <button class="mm-rm-check-btn${isDone ? ' checked' : ''}" type="button" data-mm-rm-toggle="${lid}" title="Đánh dấu đã hiểu">
              ${isDone ? 'Xong' : 'Chưa'}
            </button>
            <div class="mm-rm-ms-info">
              <div class="mm-rm-ms-title">${escapeHtml(lsn.title)}</div>
              <div class="mm-rm-ms-meta">Lớp ${lsn.grade} &bull; ${lsn.branch === 'algebra' ? 'Đại số' : 'Hình học'} &bull; ${getLessonFormulaCount(lsn)} CT</div>
            </div>
            <button class="mm-rm-open-btn" type="button" data-mm-rm-open="${lid}">Học ${lsnDim.is2D ? '2D' : '3D'}</button>
          </div>
        `;
      })
      .join('');

    return `
      <div class="mm-card mm-rm-stage-card">
        <div class="mm-rm-stage-head">
          <div class="mm-rm-stage-title">${escapeHtml(stage.title)}</div>
          <span class="mm-rm-stage-badge">${escapeHtml(stage.targetBadge)} &bull; ${stDone}/${stTotal}</span>
        </div>
        <div class="mm-rm-stage-goal"><strong>Mục tiêu:</strong> ${escapeHtml(stage.goal)}</div>
        <div class="mm-rm-stage-method"><strong>Cách tự học:</strong> ${escapeHtml(stage.studyMethod)} <em>(${escapeHtml(stage.dailyPace)})</em></div>
        <div class="mm-rm-ms-list">${itemsHtml}</div>
      </div>
    `;
  }).join('');

  stagesEl.querySelectorAll<HTMLButtonElement>('[data-mm-rm-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.dataset.mmRmToggle;
      if (lid) toggleLessonCompleted(lid);
    });
  });

  stagesEl.querySelectorAll<HTMLButtonElement>('[data-mm-rm-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.dataset.mmRmOpen;
      if (lid) jumpToLessonById(lid);
    });
  });
}

function renderCatalogPane(): void {
  const roadmapEl = document.getElementById('mm-catalog-roadmap');
  const listEl = document.getElementById('mm-catalog-list');
  const bp = GRADE_BLUEPRINTS.find((b) => b.grade === activeGrade);

  if (roadmapEl) {
    if (activeTopic !== 'all') {
      const topicItems = getCatalogSearchLessons();
      const gradesFound = Array.from(new Set(topicItems.map((x) => x.grade))).sort((a, b) => a - b);
      roadmapEl.innerHTML = `
        <div class="mm-roadmap-title">CHỦ ĐỀ XUYÊN 12 LỚP: ${escapeHtml(getTopicFilterLabel(activeTopic).toUpperCase())} (${topicItems.length} BÀI)</div>
        <div class="mm-roadmap-chips">
          ${gradesFound.map((g) => `<span class="mm-rchip alg">Lớp ${g}</span>`).join('')}
        </div>
      `;
    } else if (bp) {
      roadmapEl.innerHTML = `
        <div class="mm-roadmap-title">LỘ TRÌNH LỚP ${bp.grade} (${bp.levelLabel.toUpperCase()})</div>
        <div class="mm-roadmap-chips">
          ${bp.algebraRoadmap.map((x) => `<span class="mm-rchip alg">${escapeHtml(x)}</span>`).join('')}
          ${bp.geometryRoadmap.map((x) => `<span class="mm-rchip geo">${escapeHtml(x)}</span>`).join('')}
          ${bp.olympiadHighlights.map((x) => `<span class="mm-rchip imo">${escapeHtml(x)}</span>`).join('')}
        </div>
      `;
    }
  }

  if (listEl) {
    const items = getCatalogSearchLessons();
    const q = searchQuery.trim().toLowerCase();
    const formulaMatches: Array<{ lesson: MathLessonItem; idx: number; name: string; tex: string; is2D: boolean }> = [];
    if (q.length >= 2) {
      for (const lsn of MASTER_MATH_LESSONS) {
        const sheet = getLessonFormulaSheet(lsn);
        for (let i = 0; i < sheet.length; i++) {
          const entry = sheet[i];
          const hay = `${entry.name} ${entry.tex} ${entry.note || ''}`.toLowerCase();
          if (hay.includes(q)) {
            const simPrev = resolveSubFormulaSim(lsn, entry, i);
            const dimPrev = getSandboxDimensionSpec(simPrev.sandboxKind, simPrev.sandboxVariant, simPrev.preset);
            formulaMatches.push({
              lesson: lsn,
              idx: i,
              name: entry.name,
              tex: entry.tex,
              is2D: dimPrev.is2D,
            });
            if (formulaMatches.length >= 16) break;
          }
        }
        if (formulaMatches.length >= 16) break;
      }
    }

    if (items.length === 0 && formulaMatches.length === 0) {
      listEl.innerHTML = `<div class="mm-empty-note">Không có chuyên đề hay công thức nào khớp từ khóa.</div>`;
      return;
    }

    const formulaSectionHtml =
      formulaMatches.length > 0
        ? `
        <div class="mm-cat-subsec-title">CÔNG THỨC MỞ RỘNG KHỚP TRỰC TIẾP (${formulaMatches.length} — BẤM ĐỂ MỞ NGAY MÔ PHỎNG)</div>
        ${formulaMatches
          .map(
            (m) => `
          <button class="mm-cat-item mm-cat-formula-item" type="button" data-mm-cat-f-lid="${m.lesson.id}" data-mm-cat-f-idx="${m.idx}">
            <div class="mm-cat-top">
              <span class="mm-cat-grade">Lớp ${m.lesson.grade} &bull; ${escapeHtml(m.lesson.title)}</span>
              <span class="mm-cat-formula-sim-pill">Mở ${m.is2D ? '2D' : '3D'}</span>
            </div>
            <div class="mm-cat-title">${renderInlineMath(m.name)}</div>
            <div class="mm-cat-formula-tex">${renderMathTeX(m.tex)}</div>
          </button>
        `
          )
          .join('')}
        ${items.length > 0 ? `<div class="mm-cat-subsec-title">CHUYÊN ĐỀ KHỚP (${items.length})</div>` : ''}
      `
        : '';

    listEl.innerHTML =
      formulaSectionHtml +
      items
      .map((item) => {
        const act = item.id === activeLesson.id ? ' active' : '';
        const ctCount = getLessonFormulaCount(item);
        return `
          <button class="mm-cat-item${act}" type="button" data-mm-cat-id="${item.id}">
            <div class="mm-cat-top">
              <span class="mm-cat-grade">Lớp ${item.grade} &bull; ${item.branch === 'algebra' ? 'Đại số' : 'Hình học'}</span>
              <span class="mm-cat-badges">
                <span class="mm-cat-ct-badge">${ctCount} CT</span>
                <span class="mm-diff-tag ${item.difficulty}">${diffLabel(item.difficulty)}</span>
              </span>
            </div>
            <div class="mm-cat-title">${escapeHtml(item.title)}</div>
          </button>
        `;
      })
      .join('');

    listEl.querySelectorAll<HTMLButtonElement>('[data-mm-cat-f-lid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lid = btn.dataset.mmCatFLid;
        const idx = Number(btn.dataset.mmCatFIdx);
        if (lid && Number.isFinite(idx)) {
          jumpToLessonFormula(lid, idx);
        }
      });
    });

    listEl.querySelectorAll<HTMLButtonElement>('[data-mm-cat-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = MASTER_MATH_LESSONS.find((x) => x.id === btn.dataset.mmCatId);
        if (!found) return;
        const bpFound = GRADE_BLUEPRINTS.find((b) => b.grade === found.grade);
        if (bpFound) activeTier = bpFound.tier;
        activeGrade = found.grade;
        syncTierAndGrades();
        selectLesson(found);
        setLeftSubTab('formula');
      });
    });
  }
}

function stopProofPlayback(): void {
  if (proofPlayTimerId !== null) {
    clearInterval(proofPlayTimerId);
    proofPlayTimerId = null;
  }
  const btn = document.getElementById('btn-mm-proof-play');
  const lbl = document.getElementById('mm-proof-play-label');
  btn?.classList.remove('active');
  if (lbl) lbl.textContent = 'Chạy Chứng Minh';
}

function syncProofStepUi(): void {
  const steps = activeLesson.proof?.steps || [];
  const total = steps.length;
  const counterEl = document.getElementById('mm-proof-counter');
  if (counterEl) {
    counterEl.textContent = total > 0 ? `Bước ${activeProofStep + 1} / ${total}` : 'Bước 0 / 0';
  }
  const fillEl = document.getElementById('mm-proof-progress-fill');
  if (fillEl) {
    const pct = total > 0 ? Math.round(((activeProofStep + 1) / total) * 100) : 0;
    fillEl.style.width = `${pct}%`;
  }
  const prevBtn = document.getElementById('btn-mm-proof-prev') as HTMLButtonElement | null;
  const nextBtn = document.getElementById('btn-mm-proof-next') as HTMLButtonElement | null;
  if (prevBtn) prevBtn.disabled = activeProofStep <= 0;
  if (nextBtn) nextBtn.disabled = total <= 0 || activeProofStep >= total - 1;

  const listEl = document.getElementById('mm-proof-steps-list');
  if (!listEl) return;
  listEl.querySelectorAll<HTMLButtonElement>('[data-mm-proof-step]').forEach((card) => {
    const idx = Number(card.dataset.mmProofStep);
    const isAct = idx === activeProofStep;
    card.classList.toggle('active', isAct);
    if (isAct && activeSubTab === 'proof') {
      card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });
}

function applyProofStep(stepIdx: number, applyPreset = true): void {
  const steps = activeLesson.proof?.steps || [];
  if (steps.length === 0) return;
  const clamped = Math.max(0, Math.min(steps.length - 1, stepIdx));
  activeProofStep = clamped;
  syncProofStepUi();

  const step = steps[clamped];
  if (applyPreset && (step?.sandboxPreset || activeSubFormulaSim !== null)) {
    stopSandboxAnimation();
    const hadSub = activeSubFormulaSim !== null;
    activeSubFormulaSim = null;
    syncActiveSimBanner();
    resetParamsForLesson(activeLesson, step?.sandboxPreset);
    if (hadSub || activeLesson.exampleModel) {
      const hintEl = document.getElementById('mm-sandbox-hint');
      if (hintEl) hintEl.textContent = activeLesson.sandboxHint;
      renderParamSliders();
      syncDimBadgeAndCamera(true);
    } else {
      syncSliderDomValues();
    }
    redrawSandbox();
  }
}

function toggleProofPlayback(): void {
  if (proofPlayTimerId !== null) {
    stopProofPlayback();
    return;
  }
  const steps = activeLesson.proof?.steps || [];
  if (steps.length === 0) return;

  const btn = document.getElementById('btn-mm-proof-play');
  const lbl = document.getElementById('mm-proof-play-label');
  btn?.classList.add('active');
  if (lbl) lbl.textContent = 'Dừng Chứng Minh';

  applyProofStep(0, true);
  if (steps.length === 1) {
    stopProofPlayback();
    return;
  }

  proofPlayTimerId = window.setInterval(() => {
    if (!isMasterMathModalOpen()) {
      stopProofPlayback();
      return;
    }
    if (activeProofStep < steps.length - 1) {
      applyProofStep(activeProofStep + 1, true);
    } else {
      stopProofPlayback();
    }
  }, 1800);
}

function renderProofPane(): void {
  const proof = activeLesson.proof;
  const methodEl = document.getElementById('mm-proof-method');
  const stepsHost = document.getElementById('mm-proof-steps-list');
  const qedEl = document.getElementById('mm-proof-qed');

  if (!proof) {
    if (methodEl) methodEl.textContent = '--';
    if (stepsHost) stepsHost.innerHTML = '';
    if (qedEl) qedEl.innerHTML = '--';
    syncProofStepUi();
    return;
  }

  if (methodEl) methodEl.innerHTML = renderInlineMath(proof.methodName);
  if (qedEl) qedEl.innerHTML = renderMathTeX(proof.qedTeX);

  if (stepsHost) {
    const lessonDim = getSandboxDimensionSpec(activeLesson.sandboxKind, activeLesson.sandboxVariant);
    const dimTag = lessonDim.is2D ? '2D' : '3D';
    stepsHost.innerHTML = proof.steps
      .map((st, idx) => {
        const activeCls = idx === activeProofStep ? ' active' : '';
        const mathHtml = st.mathTeX
          ? `<div class="mm-proof-step-math">${renderMathTeX(st.mathTeX)}</div>`
          : '';
        const presetBadge = st.sandboxPreset
          ? `<span class="mm-proof-3d-badge">${dimTag} Sync</span>`
          : '';
        return `
          <button class="mm-proof-step-card${activeCls}" type="button" data-mm-proof-step="${idx}">
            <div class="mm-proof-step-head">
              <span class="mm-proof-step-num">${idx + 1}</span>
              <span class="mm-proof-step-title">${renderInlineMath(st.stepTitle)}</span>
              ${presetBadge}
            </div>
            <div class="mm-proof-step-desc">${renderInlineMath(st.explanation)}</div>
            ${mathHtml}
          </button>
        `;
      })
      .join('');

    stepsHost.querySelectorAll<HTMLButtonElement>('[data-mm-proof-step]').forEach((card) => {
      card.addEventListener('click', () => {
        stopProofPlayback();
        const idx = Number(card.dataset.mmProofStep);
        if (!Number.isNaN(idx)) {
          applyProofStep(idx, true);
        }
      });
    });
  }

  syncProofStepUi();
}

function selectLesson(lesson: MathLessonItem, preset?: Record<string, number>): void {
  stopSandboxAnimation();
  stopProofPlayback();
  activeSubFormulaSim = null;
  activeSheetLevelFilter = 'all';
  activeLesson = lesson;
  studioLab?.stop();
  const recallHost=document.getElementById('mm-recall');
  if(recallHost)recallHost.hidden=true;
  if(activeSubTab==='lab') setLeftSubTab('formula');
  activeProofStep = 0;
  resetParamsForLesson(lesson, preset);
  renderLessonPicker();
  renderLessonContent();
  syncActiveSimBanner();
  renderProofPane();
  renderCatalogPane();
  renderParamSliders();
  syncDimBadgeAndCamera(true);
  redrawSandbox();
}

function renderLessonContent(): void {
  const bp = GRADE_BLUEPRINTS.find((b) => b.grade === activeLesson.grade);
  const lvlBadge = document.getElementById('mm-level-badge');
  if (lvlBadge) {
    lvlBadge.textContent =
      activeTopic !== 'all'
        ? `LỚP ${activeLesson.grade} • ${getTopicFilterLabel(activeTopic).toUpperCase()} • ${diffLabel(activeLesson.difficulty).toUpperCase()}`
        : `${(bp?.levelLabel || 'PHỔ THÔNG').toUpperCase()} • LỚP ${activeLesson.grade} • ${diffLabel(activeLesson.difficulty).toUpperCase()}`;
  }

  const bTag = document.getElementById('mm-lesson-branch-tag');
  if (bTag) {
    bTag.textContent = activeLesson.branchSubLabel;
    bTag.className = `mm-branch-tag ${activeLesson.branch}`;
  }

  const dTag = document.getElementById('mm-lesson-diff-tag');
  if (dTag) {
    dTag.textContent = diffLabel(activeLesson.difficulty);
    dTag.className = `mm-diff-tag ${activeLesson.difficulty}`;
  }

  const titleEl = document.getElementById('mm-lesson-title');
  if (titleEl) titleEl.textContent = activeLesson.title;
  const source=relationSource(activeLesson.id);
  const sourceHost=document.getElementById('mm-relation-source');
  if(sourceHost){
    sourceHost.replaceChildren();
    sourceHost.hidden=!source;
    if(source){
      const link=document.createElement('a');
      link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';
      link.textContent=source.name;
      link.style.color='var(--mm-accent)';
      sourceHost.append('Tham khảo kiến thức nền · ',link);
    }
  }
  const quick=document.getElementById('mm-current-practice');
  if(quick) quick.hidden=!activeLesson.id.startsWith('lab-');
  syncMarkDoneBtn();

  const fMain = document.getElementById('mm-formula-main');
  if (fMain) fMain.innerHTML = renderMathTeX(activeLesson.formulaTeX);

  const fSub = document.getElementById('mm-formula-sub');
  if (fSub) {
    if (activeLesson.subFormulaTeX) {
      fSub.style.display = 'block';
      fSub.innerHTML = renderMathTeX(activeLesson.subFormulaTeX);
    } else {
      fSub.style.display = 'none';
      fSub.innerHTML = '';
    }
  }

  const symList = document.getElementById('mm-symbol-list');
  if (symList) {
    symList.innerHTML = activeLesson.symbols
      .map(
        (s) => `
        <li class="mm-sym-item">
          <span class="mm-sym-pill ${s.colorTag || 'blue'}">${renderMathTeX(s.symbolTeX)}</span>
          <span class="mm-sym-desc">${renderInlineMath(s.meaning)}</span>
        </li>
      `
      )
      .join('');
  }

  const pitfallsCard = document.getElementById('mm-pitfalls-card');
  const pitfallsList = document.getElementById('mm-pitfalls-list');
  const pitfallsCount = document.getElementById('mm-pitfalls-count');
  if (pitfallsCard && pitfallsList) {
    const pitfalls = resolveLessonPitfalls(activeLesson);
    if (pitfalls.length > 0) {
      pitfallsCard.style.display = 'flex';
      if (pitfallsCount) pitfallsCount.textContent = `${pitfalls.length} lưu ý`;
      pitfallsList.innerHTML = pitfalls
        .map((item) => `<li class="mm-pitfall-item">${renderInlineMath(item)}</li>`)
        .join('');
    } else {
      pitfallsCard.style.display = 'none';
      pitfallsList.innerHTML = '';
    }
  }

  const sheetCard = document.getElementById('mm-formula-sheet-card');
  const sheetCount = document.getElementById('mm-formula-sheet-count');
  const sheetList = document.getElementById('mm-formula-sheet-list');
  const sheetFilterBar = document.getElementById('mm-sheet-filter-bar');
  if (sheetCard && sheetList) {
    const entries = getLessonFormulaSheet(activeLesson);
    if (entries.length > 0) {
      sheetCard.style.display = 'flex';
      const hasAdv = entries.some((e) => e.level === 'advanced');
      const hasImo = entries.some((e) => e.level === 'olympiad');
      if (sheetFilterBar) {
        sheetFilterBar.style.display = hasAdv || hasImo ? 'inline-flex' : 'none';
        sheetFilterBar.querySelectorAll<HTMLButtonElement>('[data-mm-sheet-flt]').forEach((fb) => {
          const flt = (fb.dataset.mmSheetFlt as DifficultyFilter) || 'all';
          fb.classList.toggle('active', flt === activeSheetLevelFilter);
          if (flt === 'advanced') fb.style.display = hasAdv ? '' : 'none';
          if (flt === 'olympiad') fb.style.display = hasImo ? '' : 'none';
        });
      }

      const filteredWithIdx = entries
        .map((entry, sIdx) => ({ entry, sIdx }))
        .filter(({ entry }) => {
          if (activeSheetLevelFilter === 'all') return true;
          const effLevel: MathDifficulty = entry.level || 'basic';
          return effLevel === activeSheetLevelFilter;
        });

      if (sheetCount) {
        sheetCount.textContent =
          activeSheetLevelFilter === 'all'
            ? `${entries.length} công thức`
            : `${filteredWithIdx.length} / ${entries.length} công thức`;
      }

      sheetList.innerHTML = filteredWithIdx.length === 0
        ? `<div class="mm-empty-note">Không có công thức mở rộng nào ở mức lọc này.</div>`
        : filteredWithIdx
        .map(({ entry, sIdx }) => {
          const lvlBadge = entry.level
            ? `<span class="mm-diff-tag ${entry.level}">${diffLabel(entry.level)}</span>`
            : '';
          const previewSim = resolveSubFormulaSim(activeLesson, entry, sIdx);
          const previewDim = getSandboxDimensionSpec(
            previewSim.sandboxKind,
            previewSim.sandboxVariant,
            previewSim.preset
          );
          const idxBadge = `<span class="mm-sheet-idx-badge">${String(sIdx + 1).padStart(2, '0')}</span>`;
          const copyBtn = `<button class="mm-sheet-copy-btn" type="button" data-mm-sheet-copy="${sIdx}" title="Sao chép mã LaTeX"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>`;
          const simBtn = `<button class="mm-sheet-sim-btn" type="button" data-mm-sheet-sim="${sIdx}"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg><span>${previewSim.shared?'Mẫu chung':previewDim.is2D ? '2D' : '3D'}</span></button>`;
          const resolvedProof = resolveSubFormulaProof(activeLesson, entry);
          const proofBtn = `<button class="mm-sheet-proof-btn" type="button" data-mm-sheet-proof="${sIdx}" aria-expanded="false" aria-controls="mm-sheet-proof-drawer-${sIdx}">${resolvedProof.alternatives?.length?`${1+resolvedProof.alternatives.length} cách giải`:resolvedProof.outline?"Lược đồ":entry.derivation?"Giải thích":resolvedProof.guide?"Gợi ý":"Chứng minh"}</button>`;
          const noteHtml = entry.note
            ? `<div class="mm-sheet-item-note">${renderInlineMath(entry.note)}</div>`
            : '';
          const paths=[resolvedProof,...(resolvedProof.alternatives??[])];
          const proofDrawerHtml = `
            <div class="mm-sheet-proof-drawer" id="mm-sheet-proof-drawer-${sIdx}" style="display: none;">
              ${paths.length>1?`<div role="group" aria-label="Chọn cách giải" class="mm-proof-choices">
                ${paths.map((p,i)=>`<button type="button" data-mm-path="${i}" title="${escapeHtml(p.method)}" aria-pressed="${i===0}">Cách ${i+1}</button>`).join('')}
              </div>`:''}
              ${paths.map((p,i)=>`<section class="mm-proof-path" data-mm-method="${i}"${i?' hidden':''}>${proofContent(p)}</section>`).join('')}
              <button type="button" class="mm-btn-tiny" data-ml-recall="${sIdx}">Ôn công thức này</button>
              <button type="button" class="mm-btn-tiny" data-ml-ask="${sIdx}">Hỏi gia sư về công thức này</button>
              <div class="mm-sheet-proof-qed"><span class="mm-sheet-proof-lbl">${resolvedProof.outline?"Mệnh đề":resolvedProof.guide?"Cần chỉ ra":"Kết luận"}</span> ${renderMathTeX(resolvedProof.qedTeX)}</div>
            </div>
          `;
          const isAct = activeSubFormulaSim !== null && activeSubFormulaSim.idx === sIdx ? ' active' : '';
          return `
            <div class="mm-sheet-item${isAct}" data-mm-sheet-idx="${sIdx}">
              <div class="mm-sheet-item-top">
                <span class="mm-sheet-item-name">${idxBadge}${renderInlineMath(entry.name)}</span>
                <span class="mm-sheet-actions">${lvlBadge}${copyBtn}${proofBtn}${simBtn}</span>
              </div>
              <div class="mm-sheet-item-math">${renderMathTeX(entry.tex)}</div>
              ${noteHtml}
              ${proofDrawerHtml}
            </div>
          `;
        })
        .join('');

      const activateSubFormulaSim = (idx: number) => {
        const entry = entries[idx];
        if (!entry) return;
        stopSandboxAnimation();
        stopProofPlayback();
        const sim = resolveSubFormulaSim(activeLesson, entry, idx);
        activeSubFormulaSim = { idx, name: entry.name, sim };
        currentParams = {};
        for (const p of sim.params) {
          currentParams[p.key] = sim.preset[p.key] !== undefined ? sim.preset[p.key] : p.defaultValue;
        }
        const hintEl = document.getElementById('mm-sandbox-hint');
        if (hintEl) hintEl.textContent = sim.sandboxHint;
        syncActiveSimBanner();
        renderParamSliders();
        syncDimBadgeAndCamera(true);
        redrawSandbox();
      };

      sheetList.querySelectorAll<HTMLButtonElement>('[data-ml-recall]').forEach(btn=>btn.onclick=()=>practiceFormula(activeLesson,Number(btn.dataset.mlRecall)));
      sheetList.querySelectorAll<HTMLButtonElement>('[data-ml-ask]').forEach(btn=>btn.onclick=()=>{
        activateSubFormulaSim(Number(btn.dataset.mlAsk));
        studioLab?.ask('Chứng minh công thức đang chọn, ghi rõ giả thiết và từng suy luận.');
      });
      sheetList.querySelectorAll<HTMLButtonElement>('[data-mm-sheet-sim]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.mmSheetSim);
          activateSubFormulaSim(idx);
        });
      });

      sheetList.querySelectorAll<HTMLButtonElement>('[data-mm-sheet-copy]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.mmSheetCopy);
          const entry = entries[idx];
          if (entry) copyTexToClipboard(entry.tex, btn);
        });
      });

      sheetList.querySelectorAll<HTMLButtonElement>('[data-mm-path]').forEach(choice=>{
        choice.addEventListener('click',()=>{
          const parent=choice.closest('.mm-sheet-proof-drawer');
          parent?.querySelectorAll<HTMLButtonElement>('[data-mm-path]').forEach(el=>el.setAttribute('aria-pressed',String(el===choice)));
          parent?.querySelectorAll<HTMLElement>('[data-mm-method]').forEach(el=>{el.hidden=el.dataset.mmMethod!==choice.dataset.mmPath;});
        });
      });
      sheetList.querySelectorAll<HTMLButtonElement>('[data-mm-sheet-proof]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.mmSheetProof);
          const drawer = document.getElementById(`mm-sheet-proof-drawer-${idx}`);
          if (!drawer) return;
          const opening = drawer.style.display === 'none';
          drawer.style.display = opening ? 'flex' : 'none';
          btn.classList.toggle('active', opening);
          btn.setAttribute('aria-expanded',String(opening));
          if (opening) {
            if(activeSubFormulaSim?.idx!==idx)activateSubFormulaSim(idx);
            const item=btn.closest<HTMLElement>('.mm-sheet-item');
            item?.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
          }
        });
      });
    } else {
      sheetCard.style.display = 'flex';
      sheetList.innerHTML = '';
    }
    showExplorer(activeLesson, MASTER_MATH_LESSONS, jumpToLessonFormula);
  }

  const exList = document.getElementById('mm-examples-list');
  if (exList) {
    exList.innerHTML = activeLesson.examples
      .slice(0, 2)
      .map(
        (ex, idx) => `
        <div class="mm-example-item">
          <div class="mm-example-top">
            <span class="mm-example-title">${escapeHtml(ex.title)}</span>
            <button class="mm-btn-sim-ex" type="button" data-mm-ex-idx="${idx}">Xem Trên 3D</button>
          </div>
          <div class="mm-example-prob">${renderInlineMath(ex.problem)}</div>
          <div class="mm-example-step">${renderInlineMath(ex.substitutionTeX)}</div>
        </div>
      `
      )
      .join('');

    exList.querySelectorAll<HTMLButtonElement>('[data-mm-ex-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.mmExIdx);
        const ex = activeLesson.examples[idx];
        if (!ex) return;
        stopSandboxAnimation();
        const hadSub = activeSubFormulaSim !== null;
        activeSubFormulaSim = null;
        syncActiveSimBanner();
        resetParamsForLesson(activeLesson, ex.presetParams);
        if (hadSub || activeLesson.exampleModel) {
          const hintEl = document.getElementById('mm-sandbox-hint');
          if (hintEl) hintEl.textContent = activeLesson.sandboxHint;
          renderParamSliders();
          syncDimBadgeAndCamera(true);
        } else {
          syncSliderDomValues();
        }
        redrawSandbox();
      });
    });
  }

  const practiceEl = document.getElementById('mm-practice-card');
  if (practiceEl) {
    const ex0 = activeLesson.examples[0];
    const step0 = activeLesson.proof?.steps?.[0];
    const hint1 = step0
      ? `Gợi ý 1 (Hướng chứng minh): ${step0.stepTitle} — ${step0.explanation}`
      : `Gợi ý 1: Thay trực tiếp các thông số vào công thức chính của bài.`;
    const hint2 = ex0
      ? `Gợi ý 2 (Thế số): ${ex0.substitutionTeX}`
      : `Gợi ý 2: Kiểm tra lại bằng thanh trượt mô phỏng bên phải.`;
    const answerTxt = ex0 ? ex0.resultText : activeLesson.proof?.qedTeX || '';
    const curStatus = practiceStatusMap.get(activeLesson.id);
    let okCount = 0;
    let revCount = 0;
    practiceStatusMap.forEach((v) => {
      if (v === 'correct') okCount++;
      else revCount++;
    });
    practiceEl.innerHTML = `
      <div class="mm-sec-title">LUYỆN TẬP TỰ KIỂM TRA (GỢI Ý 2 TẦNG &amp; TỰ CHẤM)</div>
      <div class="mm-prac-q">${ex0 ? renderInlineMath(ex0.problem) : escapeHtml(activeLesson.title)}</div>
      <div class="mm-prac-btns">
        <button class="mm-btn-tiny" type="button" data-mm-prac="h1">Mở Gợi Ý 1</button>
        <button class="mm-btn-tiny" type="button" data-mm-prac="h2">Mở Gợi Ý 2</button>
        <button class="mm-btn-tiny" type="button" data-mm-prac="ans">Xem Đáp Án</button>
        <button class="mm-btn-tiny${curStatus === 'correct' ? ' active' : ''}" type="button" data-mm-grade-self="correct">Làm Đúng</button>
        <button class="mm-btn-tiny${curStatus === 'review' ? ' active' : ''}" type="button" data-mm-grade-self="review">Cần Ôn Lại</button>
      </div>
      <div class="mm-rm-next-note">Tiến độ luyện tập: <strong>${okCount}</strong> bài làm đúng &bull; <strong>${revCount}</strong> bài cần ôn lại</div>
      <div id="mm-prac-h1" class="mm-prac-reveal" style="display:none;">${renderInlineMath(hint1)}</div>
      <div id="mm-prac-h2" class="mm-prac-reveal" style="display:none;">${renderInlineMath(hint2)}</div>
      <div id="mm-prac-ans" class="mm-prac-reveal ans" style="display:none;"><strong>Đáp án chuẩn:</strong> ${renderInlineMath(answerTxt)}</div>
    `;
    practiceEl.querySelectorAll<HTMLButtonElement>('[data-mm-grade-self]').forEach((b) => {
      b.addEventListener('click', () => {
        const st = b.dataset.mmGradeSelf === 'correct' ? 'correct' : 'review';
        setPracticeStatus(activeLesson.id, st);
      });
    });
    practiceEl.querySelectorAll<HTMLButtonElement>('[data-mm-prac]').forEach((b) => {
      b.addEventListener('click', () => {
        const key = b.dataset.mmPrac;
        const target = document.getElementById(`mm-prac-${key}`);
        if (target) {
          const showing = target.style.display !== 'none';
          target.style.display = showing ? 'none' : 'block';
          b.classList.toggle('active', !showing);
        }
      });
    });
  }

  const hintEl = document.getElementById('mm-sandbox-hint');
  if (hintEl) hintEl.textContent = activeLesson.sandboxHint;
}

function renderParamSliders(): void {
  const host = document.getElementById('mm-params-list');
  if (!host) return;
  const spec = getActiveSimSpec();
  // Hide locked metadata params (e.g. exprId, mode where min === max) so the control deck stays crisp!
  const interactiveParams = spec.params.filter((p) => p.max > p.min);
  host.classList.toggle('single-col', interactiveParams.length === 1);
  host.innerHTML = interactiveParams
    .map((p) => {
      const val = currentParams[p.key] ?? p.defaultValue;
      const pct = Math.max(0, Math.min(100, ((val - p.min) / Math.max(1e-6, p.max - p.min)) * 100));
      const unit = p.unit ? ` ${p.unit}` : '';
      return `
        <div class="mm-param-row">
          <div class="mm-param-label-row">
            <span class="mm-param-name">${escapeHtml(p.label)}</span>
            <div class="mm-number-wrap"><input type="number" class="mm-number" aria-label="Nhập ${escapeHtml(p.label)}" min="${p.min}" max="${p.max}" step="${p.step}" value="${val}" data-mm-val-for="${p.key}" />${escapeHtml(unit)}
              <button type="button" data-mm-reset-param="${p.key}" title="Đặt lại ${escapeHtml(p.label)}" aria-label="Đặt lại ${escapeHtml(p.label)}">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 1 3 7M3 5v7h7"/></svg>
              </button>
            </div>
          </div>
          <input
            class="mm-param-slider" aria-label="${escapeHtml(p.label)}"
            type="range"
            min="${p.min}"
            max="${p.max}"
            step="${p.step}"
            value="${val}"
            style="--mm-pct: ${pct.toFixed(1)}%;"
            data-mm-param="${p.key}"
          />
        </div>
      `;
    })
    .join('');

  host.querySelectorAll<HTMLInputElement>('[data-mm-param]').forEach((slider) => {
    slider.addEventListener('input', () => {
      const key = slider.dataset.mmParam;
      if (!key) return;
      stopSandboxAnimation();
      currentParams[key] = Number(slider.value);
      syncSliderDomValues();
      redrawSandbox();
    });
  });

  host.querySelectorAll<HTMLInputElement>('[data-mm-val-for]').forEach(box=>{
    const key=box.dataset.mmValFor!;
    const range=host.querySelector<HTMLInputElement>('[data-mm-param="'+key+'"]')!;
    const commit=()=>{
      if(Number.isFinite(box.valueAsNumber)){
        range.value=box.value;
        range.dispatchEvent(new Event('input'));
      }
      box.value=range.value;
    };
    box.onfocus=()=>stopSandboxAnimation();
    box.onchange=commit;
    box.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();box.blur();}};
  });
  host.querySelectorAll<HTMLElement>('[data-mm-reset-param]').forEach((badge) => {
    badge.addEventListener('click', () => {
      const key = badge.dataset.mmResetParam;
      if (!key) return;
      const pDef = spec.params.find((x) => x.key === key);
      if (!pDef) return;
      currentParams[key] = spec.preset[key] !== undefined ? spec.preset[key] : pDef.defaultValue;
      syncSliderDomValues();
      redrawSandbox();
    });
  });
}

function syncSliderDomValues(): void {
  const host = document.getElementById('mm-params-list');
  if (!host) return;
  const spec = getActiveSimSpec();
  for (const p of spec.params) {
    if (p.max <= p.min) continue;
    const val = currentParams[p.key] ?? p.defaultValue;
    const pct = Math.max(0, Math.min(100, ((val - p.min) / Math.max(1e-6, p.max - p.min)) * 100));
    const slider = host.querySelector<HTMLInputElement>(`[data-mm-param="${p.key}"]`);
    if (slider) {
      if (slider.value !== String(val)) slider.value = String(val);
      slider.style.setProperty('--mm-pct', `${pct.toFixed(1)}%`);
    }
    const badge = host.querySelector<HTMLInputElement>(`[data-mm-val-for="${p.key}"]`);
    if (badge && badge!==document.activeElement) badge.value=String(val);
  }
}

import {solveSystem,equation} from './mathCurriculum/linearSystem';

function redrawSandbox(): void {
  const engine = ensureSandbox3d();
  if (!engine) return;
  const spec = getActiveSimSpec();
  const virtualLesson: MathLessonItem = activeSubFormulaSim
    ? {
        ...activeLesson,
        sandboxKind: spec.sandboxKind,
        sandboxVariant: spec.sandboxVariant,
        params: spec.params,
      }
    : activeLesson;
  lastResult = engine.renderLesson(virtualLesson, currentParams);
  const compare=document.getElementById('mm-model-compare');
  const diagram=spec.sandboxVariant.startsWith('diagram:');
  if(compare){
    compare.hidden=!diagram;
    compare.setAttribute('aria-pressed',String(!!currentParams.compare));
    compare.querySelector('span')!.textContent=currentParams.compare?'Về hình gốc':'So sánh 3D';
  }
  const hint=document.getElementById('mm-sandbox-hint');
  const system=spec.sandboxVariant==='system_2d'||spec.sandboxVariant.startsWith('system:');
  if(hint){
    hint.textContent=spec.sandboxHint;
    hint.hidden=diagram||system||spec.sandboxVariant.startsWith('focus:')||!hint.textContent||hint.textContent===lastResult.detail;
  }
  const legend=document.getElementById('mm-system-legend');
  if(legend){
    legend.hidden=!system;
    if(system)solveSystem(currentParams).lines.forEach((line,i)=>legend.children[i].textContent=(i?'d₂   ':'d₁   ')+equation(line));
  }
  const values=document.getElementById('mm-view-values');
  if(values)values.textContent=diagram?spec.params.filter(p=>p.max>p.min).map(p=>{
    const label=spec.sandboxVariant==='diagram:676'?(p.key==='x'?'a':'n'):p.key;
    return label+' = '+currentParams[p.key];
  }).join('   ·   '):'';
  syncDimBadgeAndCamera(false);
  const hEl = document.getElementById('mm-live-headline');
  const dEl = document.getElementById('mm-live-detail');
  if (hEl) hEl.textContent = lastResult.headline;
  const variation=document.getElementById('mm-variation');
  if(variation){
    variation.hidden=spec.sandboxVariant!=='focus:school-12-variation';
    if(!variation.hidden){
      const {x:a,y:b}=currentParams;
      const values=[['t','−∞','',-a,'',a,'','+∞'],
        ['f′(t)','','+','0','−','0','+',''],
        ['f(t)','−∞','↗',b+2*a**3,'↘',b-2*a**3,'↗','+∞']];
      variation.innerHTML='<table aria-label="Bảng biến thiên"><tbody>'+values.map(([title,...row])=>
        '<tr><th scope="row">'+title+'</th>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>'
      ).join('')+'</tbody></table>';
    }else if(variation.firstChild)variation.replaceChildren();
  }
  if (dEl) {
    if(spec.sandboxVariant.startsWith('focus:')&&lastResult.detail.includes('$'))dEl.innerHTML=renderInlineMath(lastResult.detail);
    else dEl.textContent=lastResult.detail;
  }

  const readoutEl = document.getElementById('mm-live-readout');
  const badgeEl = document.getElementById('mm-special-badge');
  const msgEl = document.getElementById('mm-special-msg');
  const st = lastResult.specialState;
  if (readoutEl) {
    readoutEl.classList.remove(
      'has-special',
      'special-equality',
      'special-tangent',
      'special-optimal',
      'special-complete'
    );
    if (st) {
      readoutEl.classList.add('has-special', `special-${st.kind}`);
    }
  }
  if (badgeEl) {
    if (st) {
      badgeEl.style.display = 'inline-flex';
      badgeEl.textContent = st.badge;
      badgeEl.className = `mm-special-badge kind-${st.kind}`;
    } else {
      badgeEl.style.display = 'none';
      badgeEl.textContent = '';
    }
  }
  if (msgEl) {
    if (st && st.message) {
      msgEl.style.display = 'block';
      msgEl.textContent = st.message;
    } else {
      msgEl.style.display = 'none';
      msgEl.textContent = '';
    }
  }
}

// =========================================================================
// KHO ĐỀ & CHẤM ĐIỂM TỰ ĐỘNG + SRS (1/3/7 NGÀY) + MOCK TIMER + IMO 7-POINT
// =========================================================================
type ExamplesMode = 'local' | 'solver' | 'bank';
type BankFilterMode = 'all' | MathProblemLevel | 'due';

interface BankSrsRecord {
  attempts: number;
  correct: number;
  streak: number;
  nextReviewTs: number;
  lastRubricScore?: number;
}

const BANK_SRS_STORAGE_KEY = 'mate_mm_srs_bank_v1';
const DAY_MS = 24 * 60 * 60 * 1000;
const bankSrsMap = new Map<string, BankSrsRecord>();

let activeExamplesMode: ExamplesMode = 'local';
let activeBankFilter: BankFilterMode = 'all';
let activeBankProblemId: string = OLYMPIAD_PROBLEM_BANK[0]?.id || '';
let selectedMcqIdx: number | null = null;
let lastBankFeedback: { problemId: string; ok: boolean; message: string } | null = null;

let mockTimerTotalSec = 30 * 60;
let mockTimerRemainingSec = 30 * 60;
let mockTimerIntervalId: number | null = null;

function loadBankSrs(): void {
  try {
    const raw = localStorage.getItem(BANK_SRS_STORAGE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object') {
      bankSrsMap.clear();
      Object.entries(obj).forEach(([k, v]) => {
        if (v && typeof v === 'object') {
          const rec = v as Partial<BankSrsRecord>;
          bankSrsMap.set(k, {
            attempts: Number(rec.attempts) || 0,
            correct: Number(rec.correct) || 0,
            streak: Number(rec.streak) || 0,
            nextReviewTs: Number(rec.nextReviewTs) || 0,
            lastRubricScore: typeof rec.lastRubricScore === 'number' ? rec.lastRubricScore : undefined,
          });
        }
      });
    }
  } catch {
    // ignore storage errors
  }
}

function saveBankSrs(): void {
  try {
    const out: Record<string, BankSrsRecord> = {};
    bankSrsMap.forEach((v, k) => {
      out[k] = v;
    });
    localStorage.setItem(BANK_SRS_STORAGE_KEY, JSON.stringify(out));
  } catch {
    // ignore quota errors
  }
}

function isProblemDueForSrs(problemId: string, nowTs = Date.now()): boolean {
  const rec = bankSrsMap.get(problemId);
  if (!rec || rec.attempts === 0) return false;
  return rec.nextReviewTs <= nowTs;
}

function recordBankResult(problem: MathExamProblem, isCorrect: boolean, rubricScore?: number): number {
  const prev = bankSrsMap.get(problem.id) || {
    attempts: 0,
    correct: 0,
    streak: 0,
    nextReviewTs: 0,
  };
  const nextStreak = isCorrect ? prev.streak + 1 : 0;
  const intervalDays = !isCorrect ? 0 : nextStreak === 1 ? 1 : nextStreak === 2 ? 3 : 7;
  const nextRec: BankSrsRecord = {
    attempts: prev.attempts + 1,
    correct: prev.correct + (isCorrect ? 1 : 0),
    streak: nextStreak,
    nextReviewTs: Date.now() + intervalDays * DAY_MS,
    lastRubricScore: rubricScore !== undefined ? rubricScore : prev.lastRubricScore,
  };
  bankSrsMap.set(problem.id, nextRec);
  saveBankSrs();
  if (isCorrect && !completedLessonIds.has(problem.linkedLessonId)) {
    completedLessonIds.add(problem.linkedLessonId);
    saveImoProgress();
    syncMarkDoneBtn();
    renderRoadmapPane();
  }
  return intervalDays;
}

const parseMathNumericInput=numericAnswer;

function formatTimerClock(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function stopMockTimer(): void {
  if (mockTimerIntervalId !== null) {
    window.clearInterval(mockTimerIntervalId);
    mockTimerIntervalId = null;
  }
}

function toggleMockTimer(): void {
  if (mockTimerIntervalId !== null) {
    stopMockTimer();
    renderBankTimerCard();
    return;
  }
  if (mockTimerRemainingSec <= 0) {
    mockTimerRemainingSec = mockTimerTotalSec;
  }
  mockTimerIntervalId = window.setInterval(() => {
    mockTimerRemainingSec = Math.max(0, mockTimerRemainingSec - 1);
    const clockEl = document.getElementById('mm-mock-timer-clock');
    if (clockEl) {
      clockEl.textContent = formatTimerClock(mockTimerRemainingSec);
      clockEl.classList.toggle('low', mockTimerRemainingSec <= 300);
    }
    if (mockTimerRemainingSec <= 0) {
      stopMockTimer();
      renderBankTimerCard();
    }
  }, 1000);
  renderBankTimerCard();
}

function setExamplesMode(mode: ExamplesMode): void {
  activeExamplesMode = mode;
  document.querySelectorAll<HTMLButtonElement>('[data-mm-ex-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mmExMode === mode);
  });
  const localEl = document.getElementById('mm-ex-local-view');
  const solverEl = document.getElementById('mm-ex-solver-view');
  const bankEl = document.getElementById('mm-ex-bank-view');
  if (localEl) localEl.style.display = mode === 'local' ? 'flex' : 'none';
  if (solverEl) solverEl.style.display = mode === 'solver' ? 'flex' : 'none';
  if (bankEl) bankEl.style.display = mode === 'bank' ? 'flex' : 'none';
  if (mode === 'solver' && solverEl) {
    renderMathStepSolver(solverEl);
  }
  if (mode === 'bank') {
    renderProblemBankAll();
  }
}

function getFilteredBankProblems(): MathExamProblem[] {
  const nowTs = Date.now();
  if (activeBankFilter === 'all') return OLYMPIAD_PROBLEM_BANK;
  if (activeBankFilter === 'due') {
    return OLYMPIAD_PROBLEM_BANK.filter((p) => isProblemDueForSrs(p.id, nowTs));
  }
  return OLYMPIAD_PROBLEM_BANK.filter((p) => p.level === activeBankFilter);
}

function renderBankTimerCard(): void {
  const host = document.getElementById('mm-bank-timer-card');
  if (!host) return;
  const running = mockTimerIntervalId !== null;
  host.innerHTML = `
    <div class="mm-bank-timer-row">
      <div class="mm-bank-timer-left">
        <div class="mm-sec-title">ĐỒNG HỒ THI THỬ (MOCK EXAM)</div>
        <div id="mm-mock-timer-clock" class="mm-mock-timer-clock${mockTimerRemainingSec <= 300 ? ' low' : ''}">${formatTimerClock(mockTimerRemainingSec)}</div>
      </div>
      <div class="mm-bank-timer-actions">
        <button class="mm-btn-tiny${mockTimerTotalSec === 1800 ? ' active' : ''}" type="button" data-mm-timer-preset="1800">30 phút</button>
        <button class="mm-btn-tiny${mockTimerTotalSec === 16200 ? ' active' : ''}" type="button" data-mm-timer-preset="16200">4h30 IMO</button>
        <button id="btn-mm-timer-toggle" class="mm-btn-tiny${running ? ' active' : ''}" type="button">${running ? 'Tạm Dừng' : 'Bắt Đầu'}</button>
        <button id="btn-mm-timer-reset" class="mm-btn-tiny" type="button">Đặt Lại</button>
      </div>
    </div>
  `;

  host.querySelectorAll<HTMLButtonElement>('[data-mm-timer-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = Number(btn.dataset.mmTimerPreset) || 1800;
      stopMockTimer();
      mockTimerTotalSec = sec;
      mockTimerRemainingSec = sec;
      renderBankTimerCard();
    });
  });

  document.getElementById('btn-mm-timer-toggle')?.addEventListener('click', () => {
    toggleMockTimer();
  });

  document.getElementById('btn-mm-timer-reset')?.addEventListener('click', () => {
    stopMockTimer();
    mockTimerRemainingSec = mockTimerTotalSec;
    renderBankTimerCard();
  });
}

function renderBankStatsCard(): void {
  const host = document.getElementById('mm-bank-stats-card');
  if (!host) return;
  const nowTs = Date.now();
  let solvedCount = 0;
  let dueCount = 0;
  const catStats: Record<MathProblemCategory, { attempts: number; correct: number }> = {
    basic_arith: { attempts: 0, correct: 0 },
    geometry: { attempts: 0, correct: 0 },
    algebra_ineq: { attempts: 0, correct: 0 },
    number_theory: { attempts: 0, correct: 0 },
    combinatorics: { attempts: 0, correct: 0 },
    calculus: { attempts: 0, correct: 0 },
  };

  for (const p of OLYMPIAD_PROBLEM_BANK) {
    const rec = bankSrsMap.get(p.id);
    if (rec && rec.attempts > 0) {
      catStats[p.category].attempts += rec.attempts;
      catStats[p.category].correct += rec.correct;
      if (rec.streak > 0) solvedCount++;
      if (rec.nextReviewTs <= nowTs) dueCount++;
    }
  }

  const pillsHtml = (Object.keys(catStats) as MathProblemCategory[])
    .map((cat) => {
      const st = catStats[cat];
      const pct = st.attempts > 0 ? Math.round((st.correct / st.attempts) * 100) : null;
      const cls = pct === null ? 'neutral' : pct < 60 ? 'weak' : 'strong';
      const valTxt = pct === null ? '--' : `${pct}%`;
      return `<span class="mm-weak-pill ${cls}">${escapeHtml(PROBLEM_CATEGORY_LABELS[cat])}: <strong>${valTxt}</strong></span>`;
    })
    .join('');

  host.innerHTML = `
    <div class="mm-bank-stats-top">
      <div class="mm-sec-title">THỐNG KÊ ĐIỂM YẾU &amp; LỊCH ÔN SRS (1 / 3 / 7 NGÀY)</div>
      <span class="mm-bank-stats-kpi">Đã đạt: <strong>${solvedCount}/${OLYMPIAD_PROBLEM_BANK.length}</strong> &bull; Đến hạn ôn: <strong>${dueCount}</strong></span>
    </div>
    <div class="mm-weak-pills-row">${pillsHtml}</div>
  `;
}

function renderBankFilters(): void {
  const host = document.getElementById('mm-bank-filters');
  if (!host) return;
  const nowTs = Date.now();
  const dueCount = OLYMPIAD_PROBLEM_BANK.filter((p) => isProblemDueForSrs(p.id, nowTs)).length;
  const basicCount = OLYMPIAD_PROBLEM_BANK.filter((p) => p.level === 'basic').length;
  const advCount = OLYMPIAD_PROBLEM_BANK.filter((p) => p.level === 'advanced').length;
  const imoCount = OLYMPIAD_PROBLEM_BANK.filter((p) => p.level === 'olympiad').length;

  const items: Array<{ id: BankFilterMode; label: string }> = [
    { id: 'all', label: `Tất cả (${OLYMPIAD_PROBLEM_BANK.length})` },
    { id: 'basic', label: `Cơ bản (${basicCount})` },
    { id: 'advanced', label: `Nâng cao (${advCount})` },
    { id: 'olympiad', label: `Olympic IMO (${imoCount})` },
    { id: 'due', label: `Đến hạn ôn SRS (${dueCount})` },
  ];

  host.innerHTML = items
    .map(
      (it) =>
        `<button class="mm-bank-filter-btn${activeBankFilter === it.id ? ' active' : ''}" type="button" data-mm-bank-filter="${it.id}">${escapeHtml(it.label)}</button>`
    )
    .join('');

  host.querySelectorAll<HTMLButtonElement>('[data-mm-bank-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeBankFilter = (btn.dataset.mmBankFilter as BankFilterMode) || 'all';
      selectedMcqIdx = null;
      lastBankFeedback = null;
      renderBankFilters();
      renderBankWorkspace();
    });
  });
}

function renderBankWorkspace(): void {
  const host = document.getElementById('mm-bank-workspace');
  if (!host) return;
  const list = getFilteredBankProblems();
  if (list.length === 0) {
    host.innerHTML = `<div class="mm-empty-note">Hiện chưa có bài nào đến hạn ôn SRS. Hãy làm một bài hoặc chuyển sang bộ lọc "Tất cả".</div>`;
    return;
  }

  let currentIdx = list.findIndex((p) => p.id === activeBankProblemId);
  if (currentIdx < 0) {
    currentIdx = 0;
    activeBankProblemId = list[0].id;
    selectedMcqIdx = null;
    lastBankFeedback = null;
  }
  const prob = list[currentIdx];
  const rec = bankSrsMap.get(prob.id);
  const nowTs = Date.now();
  let srsBadge = '<span class="mm-srs-badge new">Chưa làm</span>';
  if (rec && rec.attempts > 0) {
    if (rec.nextReviewTs <= nowTs) {
      srsBadge = '<span class="mm-srs-badge due">Cần ôn ngay (SRS)</span>';
    } else {
      const daysLeft = Math.max(1, Math.ceil((rec.nextReviewTs - nowTs) / DAY_MS));
      srsBadge = `<span class="mm-srs-badge ok">Đạt • Ôn sau ${daysLeft} ngày</span>`;
    }
  }

  const optionsHtml = list
    .map((p, idx) => `<option value="${p.id}"${p.id === prob.id ? ' selected' : ''}>${idx + 1}. [${p.source}] ${escapeHtml(p.title)}</option>`)
    .join('');

  const techHtml = prob.techniques
    .map((t) => `<span class="mm-bank-tech-tag">${escapeHtml(t)}</span>`)
    .join('');

  let interactiveHtml = '';
  if (prob.answerType === 'numeric') {
    const unitHtml = prob.numericUnit ? `<span class="mm-bank-unit">${escapeHtml(prob.numericUnit)}</span>` : '';
    interactiveHtml = `
      <div class="mm-bank-grade-box">
        <label class="mm-bank-input-lbl" for="mm-bank-num-input">Nhập đáp án số (hỗ trợ phân số như 24/25 hoặc số thập phân):</label>
        <div class="mm-bank-num-row">
          <input id="mm-bank-num-input" class="mm-bank-num-input" type="text" placeholder="Ví dụ: 5050 hoặc 3/4" autocomplete="off" />
          ${unitHtml}
          <button id="btn-mm-bank-submit-num" class="mm-bank-submit-btn" type="button">Chấm Điểm</button>
        </div>
      </div>
    `;
  } else if (prob.answerType === 'mcq' && prob.mcqOptions) {
    const mcqBtns = prob.mcqOptions
      .map((opt, idx) => {
        const letter = String.fromCharCode(65 + idx);
        const selCls = selectedMcqIdx === idx ? ' selected' : '';
        return `<button class="mm-bank-mcq-opt${selCls}" type="button" data-mm-mcq-idx="${idx}"><strong>${letter}.</strong> ${escapeHtml(opt)}</button>`;
      })
      .join('');
    interactiveHtml = `
      <div class="mm-bank-grade-box">
        <div class="mm-bank-input-lbl">Chọn một đáp án đúng:</div>
        <div class="mm-bank-mcq-grid">${mcqBtns}</div>
        <button id="btn-mm-bank-submit-mcq" class="mm-bank-submit-btn" type="button">Chấm Điểm Trắc Nghiệm</button>
      </div>
    `;
  } else if (prob.answerType === 'proof_rubric' && prob.rubricSteps) {
    const checksHtml = prob.rubricSteps
      .map(
        (st, idx) => `
        <label class="mm-rubric-item">
          <input type="checkbox" class="mm-rubric-chk" data-mm-rubric-pts="${st.points}" data-mm-rubric-idx="${idx}" />
          <span class="mm-rubric-pts">+${st.points}đ</span>
          <span class="mm-rubric-desc">${escapeHtml(st.desc)}</span>
        </label>
      `
      )
      .join('');
    const prevScoreTxt =
      rec && typeof rec.lastRubricScore === 'number'
        ? ` (Lần gần nhất: ${rec.lastRubricScore}/7đ)`
        : '';
    interactiveHtml = `
      <div class="mm-bank-grade-box">
        <div class="mm-bank-input-lbl">Thang Chấm Tự Luận Chuẩn IMO (7 điểm)${prevScoreTxt}:</div>
        <div class="mm-rubric-list">${checksHtml}</div>
        <div class="mm-rubric-footer">
          <span id="mm-rubric-live-score" class="mm-rubric-live-score">Điểm tự chấm: 0 / 7 điểm</span>
          <button id="btn-mm-bank-submit-rubric" class="mm-bank-submit-btn" type="button">Lưu Điểm IMO (&ge;5đ Đạt)</button>
        </div>
      </div>
    `;
  }

  const fbHtml =
    lastBankFeedback && lastBankFeedback.problemId === prob.id
      ? `<div class="mm-bank-feedback ${lastBankFeedback.ok ? 'ok' : 'fail'}">${escapeHtml(lastBankFeedback.message)}</div>`
      : '';

  const hintsBtns = prob.hints
    .map((_, idx) => `<button class="mm-btn-tiny" type="button" data-mm-bank-hint="${idx}">Gợi Ý ${idx + 1}</button>`)
    .join('');

  const hintsBoxes = prob.hints
    .map(
      (h, idx) =>
        `<div id="mm-bank-hint-${idx}" class="mm-prac-reveal" style="display:none;"><strong>Gợi ý ${idx + 1}:</strong> ${renderInlineMath(h)}</div>`
    )
    .join('');

  host.innerHTML = `
    <div class="mm-bank-nav-row">
      <button id="btn-mm-bank-prev" class="mm-nav-btn" type="button" title="Bài trước">Trước</button>
      <select id="mm-bank-select" class="mm-lesson-select" aria-label="Chọn bài tập">${optionsHtml}</select>
      <button id="btn-mm-bank-next" class="mm-nav-btn" type="button" title="Bài tiếp theo">Sau</button>
    </div>

    <div class="mm-bank-meta-row">
      <span class="mm-diff-tag ${prob.level}">${escapeHtml(prob.source)}</span>
      <span class="mm-bank-cat-badge">${escapeHtml(PROBLEM_CATEGORY_LABELS[prob.category])}</span>
      ${srsBadge}
      <button id="btn-mm-bank-open-lesson" class="mm-rm-open-btn" type="button">Mở Bài Lý Thuyết</button>
    </div>

    <div class="mm-bank-title">${currentIdx + 1}/${list.length}. ${escapeHtml(prob.title)}</div>
    <div class="mm-bank-tech-row">${techHtml}</div>
    <div class="mm-bank-statement">${renderInlineMath(prob.statement)}</div>

    ${interactiveHtml}
    ${fbHtml}

    <div class="mm-prac-btns">
      ${hintsBtns}
      <button class="mm-btn-tiny" type="button" id="btn-mm-bank-toggle-sol">Xem Lời Giải Chuẩn</button>
    </div>
    ${hintsBoxes}
    <div id="mm-bank-solution-box" class="mm-prac-reveal ans" style="display:none;">
      <div class="mm-bank-sol-math">${renderMathTeX(prob.solutionTeX)}</div>
      <div class="mm-bank-sol-text">${renderInlineMath(prob.solutionSummary)}</div>
    </div>
  `;

  document.getElementById('btn-mm-bank-prev')?.addEventListener('click', () => {
    const nextIdx = (currentIdx - 1 + list.length) % list.length;
    activeBankProblemId = list[nextIdx].id;
    selectedMcqIdx = null;
    lastBankFeedback = null;
    renderBankWorkspace();
  });

  document.getElementById('btn-mm-bank-next')?.addEventListener('click', () => {
    const nextIdx = (currentIdx + 1) % list.length;
    activeBankProblemId = list[nextIdx].id;
    selectedMcqIdx = null;
    lastBankFeedback = null;
    renderBankWorkspace();
  });

  const selEl = document.getElementById('mm-bank-select') as HTMLSelectElement | null;
  selEl?.addEventListener('change', () => {
    activeBankProblemId = selEl.value;
    selectedMcqIdx = null;
    lastBankFeedback = null;
    renderBankWorkspace();
  });

  document.getElementById('btn-mm-bank-open-lesson')?.addEventListener('click', () => {
    jumpToLessonById(prob.linkedLessonId);
  });

  const submitNumeric = () => {
    const inp = document.getElementById('mm-bank-num-input') as HTMLInputElement | null;
    if (!inp || prob.expectedNumeric === undefined) return;
    const parsed = parseMathNumericInput(inp.value);
    if (parsed === null) {
      lastBankFeedback = {
        problemId: prob.id,
        ok: false,
        message: 'Định dạng chưa hợp lệ. Vui lòng nhập số (ví dụ 5050, 7.2) hoặc phân số (ví dụ 3/4).',
      };
      renderBankWorkspace();
      return;
    }
    const tol = prob.numericTolerance ?? 1e-4;
    const isOk = Math.abs(parsed - prob.expectedNumeric) <= tol;
    const days = recordBankResult(prob, isOk);
    lastBankFeedback = {
      problemId: prob.id,
      ok: isOk,
      message: isOk
        ? `Chính xác! Đáp án ${prob.expectedNumeric}. Lịch ôn SRS tiếp theo: sau ${days} ngày.`
        : `Chưa đúng (bạn nhập ${inp.value.trim()}). Bài này được xếp vào hàng "Cần ôn ngay (SRS)" — hãy mở Gợi ý hoặc Lời giải!`,
    };
    renderBankStatsCard();
    renderBankFilters();
    renderBankWorkspace();
  };

  document.getElementById('btn-mm-bank-submit-num')?.addEventListener('click', submitNumeric);
  document.getElementById('mm-bank-num-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitNumeric();
  });

  host.querySelectorAll<HTMLButtonElement>('[data-mm-mcq-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMcqIdx = Number(btn.dataset.mmMcqIdx);
      host.querySelectorAll<HTMLButtonElement>('[data-mm-mcq-idx]').forEach((b) => {
        b.classList.toggle('selected', Number(b.dataset.mmMcqIdx) === selectedMcqIdx);
      });
    });
  });

  document.getElementById('btn-mm-bank-submit-mcq')?.addEventListener('click', () => {
    if (selectedMcqIdx === null || prob.correctMcqIndex === undefined) {
      lastBankFeedback = {
        problemId: prob.id,
        ok: false,
        message: 'Hãy chọn một phương án A, B, C hoặc D trước khi bấm Chấm Điểm.',
      };
      renderBankWorkspace();
      return;
    }
    const isOk = selectedMcqIdx === prob.correctMcqIndex;
    const days = recordBankResult(prob, isOk);
    const correctLetter = String.fromCharCode(65 + prob.correctMcqIndex);
    lastBankFeedback = {
      problemId: prob.id,
      ok: isOk,
      message: isOk
        ? `Chính xác! Đáp án ${correctLetter}. Lịch ôn SRS tiếp theo: sau ${days} ngày.`
        : `Chưa đúng. Đáp án chuẩn là ${correctLetter}. Bài này đã được đưa vào hàng "Cần ôn ngay (SRS)".`,
    };
    renderBankStatsCard();
    renderBankFilters();
    renderBankWorkspace();
  });

  const rubricCheckboxes = host.querySelectorAll<HTMLInputElement>('.mm-rubric-chk');
  const rubricScoreEl = document.getElementById('mm-rubric-live-score');
  const computeRubricTotal = (): number => {
    let sum = 0;
    rubricCheckboxes.forEach((chk) => {
      if (chk.checked) sum += Number(chk.dataset.mmRubricPts) || 0;
    });
    return sum;
  };
  rubricCheckboxes.forEach((chk) => {
    chk.addEventListener('change', () => {
      if (rubricScoreEl) {
        rubricScoreEl.textContent = `Điểm tự chấm: ${computeRubricTotal()} / 7 điểm`;
      }
    });
  });

  document.getElementById('btn-mm-bank-submit-rubric')?.addEventListener('click', () => {
    const score = computeRubricTotal();
    const isOk = score >= 5;
    const days = recordBankResult(prob, isOk, score);
    lastBankFeedback = {
      problemId: prob.id,
      ok: isOk,
      message: isOk
        ? `Đạt chuẩn IMO (${score}/7 điểm)! Lịch ôn SRS tiếp theo: sau ${days} ngày.`
        : `Ghi nhận ${score}/7 điểm (cần >= 5/7 để đạt). Bài này được giữ ở hàng "Cần ôn ngay (SRS)".`,
    };
    renderBankStatsCard();
    renderBankFilters();
    renderBankWorkspace();
  });

  host.querySelectorAll<HTMLButtonElement>('[data-mm-bank-hint]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = btn.dataset.mmBankHint;
      const box = document.getElementById(`mm-bank-hint-${idx}`);
      if (!box) return;
      const show = box.style.display === 'none';
      box.style.display = show ? 'block' : 'none';
      btn.classList.toggle('active', show);
    });
  });

  document.getElementById('btn-mm-bank-toggle-sol')?.addEventListener('click', (e) => {
    const box = document.getElementById('mm-bank-solution-box');
    if (!box) return;
    const show = box.style.display === 'none';
    box.style.display = show ? 'block' : 'none';
    (e.currentTarget as HTMLButtonElement | null)?.classList.toggle('active', show);
  });
}

function renderProblemBankAll(): void {
  renderBankTimerCard();
  renderBankStatsCard();
  renderBankFilters();
  renderBankWorkspace();
}

// =========================================================================
// QUICK SEARCH HEADER & INTERACTIVE LEARNING MAP (2D ROADMAP + 3D GRAPH)
// =========================================================================
let graph3d: MasterMathGraph3D | null = null;
let learningMap2d: MasterMathLearningMap2D | null = null;
let graphOverlayOpen = false;
let activeGraphView: MathGraphViewMode = 'map2d';
let activeGraphCategory = 'all';
let activeGraphStatus: MathGraphStatusFilter = 'all';
let activeGraphTier: MathGraphTierFilter = 'all';
let activeGraphQuery = '';
let selectedGraphLessonId = '';
let lastGraphMatches: GraphSearchMatch[] = [];

function renderQuickSearchDropdown(rawQuery: string): void {
  const drop = document.getElementById('mm-quick-search-dropdown');
  if (!drop) return;
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    drop.style.display = 'none';
    drop.innerHTML = '';
    return;
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  const hits: Array<{ lesson: MathLessonItem; matchedSub?: string }> = [];

  for (const lsn of MASTER_MATH_LESSONS) {
    const sheet = getLessonFormulaSheet(lsn);
    const hay = `${lsn.title} lop ${lsn.grade} ${lsn.branchSubLabel} ${lsn.formulaTeX} ${sheet
      .map((e) => `${e.name} ${e.tex} ${e.note || ''}`)
      .join(' ')}`.toLowerCase();
    if (tokens.every((tk) => hay.includes(tk))) {
      const subHit = sheet.find((e) => {
        const eh = `${e.name} ${e.tex}`.toLowerCase();
        return tokens.every((tk) => eh.includes(tk));
      });
      hits.push({ lesson: lsn, matchedSub: subHit?.name });
    }
  }

  if (hits.length === 0) {
    drop.innerHTML = `<div class="mm-qs-empty">Không tìm thấy công thức khớp "${escapeHtml(rawQuery)}". Thử bấm <strong>Graph 3D</strong> để duyệt trực quan!</div>`;
    drop.style.display = 'flex';
    return;
  }

  const top = hits.slice(0, 14);
  drop.innerHTML =
    `<div class="mm-qs-meta">Tìm thấy <strong>${hits.length}</strong> chuyên đề (hiển thị ${top.length})</div>` +
    top
      .map(
        (h) => `
        <button class="mm-qs-item" type="button" data-mm-qs-open="${h.lesson.id}">
          <div class="mm-qs-item-top">
            <span class="mm-qs-grade">Lớp ${h.lesson.grade} &bull; ${h.lesson.branch === 'algebra' ? 'Đại số' : 'Hình học'}</span>
            <span class="mm-qs-ct">${getLessonFormulaCount(h.lesson)} CT</span>
          </div>
          <div class="mm-qs-title">${escapeHtml(h.lesson.title)}</div>
          ${h.matchedSub ? `<div class="mm-qs-sub">Khớp công thức: ${escapeHtml(h.matchedSub)}</div>` : ''}
        </button>
      `
      )
      .join('');
  drop.style.display = 'flex';

  drop.querySelectorAll<HTMLButtonElement>('[data-mm-qs-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.dataset.mmQsOpen;
      if (lid) {
        jumpToLessonById(lid);
        drop.style.display = 'none';
      }
    });
  });
}

function ensureLearningMap2d(): MasterMathLearningMap2D | null {
  if (learningMap2d) return learningMap2d;
  const viewport = document.getElementById('mm-graph-2d-viewport');
  if (!viewport) return null;
  learningMap2d = new MasterMathLearningMap2D(viewport, {
    onSelectLesson: (lesson, openImmediately) => {
      selectedGraphLessonId = lesson.id;
      renderGraphInspector();
      highlightActiveSidebarRow();
      if (openImmediately) {
        toggleGraphOverlay(false);
        jumpToLessonById(lesson.id);
      }
    },
    onZoomChange: (pct) => {
      const lbl = document.getElementById('mm-lmap-zoom-label');
      if (lbl) lbl.textContent = `${pct}%`;
    },
  });
  return learningMap2d;
}

function ensureGraph3d(): MasterMathGraph3D | null {
  if (graph3d) return graph3d;
  const canvas = document.getElementById('mm-graph-canvas') as HTMLCanvasElement | null;
  if (!canvas) return null;
  const tooltip = document.getElementById('mm-graph-tooltip');
  graph3d = new MasterMathGraph3D(canvas, {
    onSelectLesson: (lesson, openImmediately) => {
      selectedGraphLessonId = lesson.id;
      renderGraphInspector();
      highlightActiveSidebarRow();
      graph3d?.setProgressState(completedLessonIds, selectedGraphLessonId);
      if (openImmediately) {
        toggleGraphOverlay(false);
        jumpToLessonById(lesson.id);
      }
    },
    onSelectCategory: (catId) => {
      activeGraphCategory = activeGraphCategory === catId ? 'all' : catId;
      renderGraphCategoryChips();
      applyGraphFilter(true);
    },
    onHoverChange: (info) => {
      if (!tooltip) return;
      if (!info) {
        tooltip.style.display = 'none';
        return;
      }
      tooltip.innerHTML = `<div class="mm-gt-title">${escapeHtml(info.title)}</div><div class="mm-gt-sub">${escapeHtml(info.subtitle)}</div>`;
      tooltip.style.display = 'block';
      const bounds=tooltip.parentElement!;
      const left=info.x+tooltip.offsetWidth+18<bounds.clientWidth?info.x+14:info.x-tooltip.offsetWidth-14;
      tooltip.style.left=Math.max(6,left)+'px';
      tooltip.style.top=Math.max(6,Math.min(info.y+8,bounds.clientHeight-tooltip.offsetHeight-8))+'px';
    },
  });
  graph3d.setTheme(activeTheme);
  return graph3d;
}

function syncGraphProgressHeader(matchCount: number): void {
  const total = MASTER_MATH_LESSONS.length;
  const done = completedLessonIds.size;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const txtEl = document.getElementById('mm-graph-progress-text');
  const fillEl = document.getElementById('mm-graph-progress-fill');
  const badgeEl = document.getElementById('mm-graph-match-badge');
  const sideCountEl = document.getElementById('mm-graph-side-count');
  if (txtEl) txtEl.textContent = `Tiến độ: ${done}/${total} chuyên đề (${pct}%)`;
  if (fillEl) fillEl.style.width = `${pct}%`;
  if (badgeEl) badgeEl.textContent = `${matchCount} bài khớp`;
  if (sideCountEl) sideCountEl.textContent = String(matchCount);
}

function syncGraphViewModeUi(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-mm-gview]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mmGview === activeGraphView);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-mm-gstatus]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mmGstatus === activeGraphStatus);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-mm-gtier]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mmGtier === activeGraphTier);
  });

  const vp2d = document.getElementById('mm-graph-2d-viewport');
  const vp3d = document.getElementById('mm-graph-3d-viewport');
  const zoomBar = document.getElementById('mm-graph-zoom-bar');
  const hintEl = document.getElementById('mm-graph-hint-text');

  const is3d = activeGraphView === 'graph3d';
  vp3d?.parentElement?.classList.toggle('mm-is-space',is3d);
  if (vp2d) vp2d.style.display = is3d ? 'none' : 'block';
  if (vp3d) vp3d.style.display = is3d ? 'block' : 'none';
  if (zoomBar) zoomBar.style.display = is3d ? 'none' : 'inline-flex';
  if (hintEl) {
    hintEl.textContent = is3d
      ? 'Kéo để xoay · Chọn tên cụm để khám phá · Nháy đúp vào sao để mở bài'
      : 'Kéo di chuyển • Cuộn phóng to • Bấm xem chuỗi kiến thức • Nháy đúp mở bài học';
  }

  if (graphOverlayOpen) {
    if (is3d) {
      const engine = ensureGraph3d();
      engine?.setTheme(activeTheme);
      engine?.setVisible(true);
    } else {
      graph3d?.setVisible(false);
    }
  }
}

function highlightActiveSidebarRow(): void {
  document.querySelectorAll<HTMLElement>('#mm-graph-results .mm-graph-res-item').forEach((row) => {
    row.classList.toggle('is-selected', row.dataset.mmGresId === selectedGraphLessonId);
  });
}

function focusLessonOnActiveGraph(lessonId: string): void {
  selectedGraphLessonId = lessonId;
  renderGraphInspector();
  highlightActiveSidebarRow();
  if (activeGraphView === 'graph3d') {
    graph3d?.focusLesson(lessonId);
  } else {
    learningMap2d?.focusLesson(lessonId);
  }
}

function renderGraphInspector(): void {
  const host = document.getElementById('mm-graph-inspector');
  if (!host) return;
  const targetId = selectedGraphLessonId || activeLesson.id;
  const chain = getLessonLearningChain(targetId);
  if (!chain) {
    host.innerHTML = `<div class="mm-graph-insp-empty">Chọn một chuyên đề trên sơ đồ để xem công thức chính, kiến thức nền tảng cần có và bài mở khóa tiếp theo.</div>`;
    return;
  }

  const { lesson, category, stage, formulaCount, prereqs, unlocks } = chain;
  const isDone = completedLessonIds.has(lesson.id);
  const diffText =
    lesson.difficulty === 'olympiad'
      ? 'Olympic / IMO'
      : lesson.difficulty === 'advanced'
        ? 'Nâng cao'
        : 'Cơ bản';

  const prereqHtml =
    prereqs.length > 0
      ? prereqs
          .slice(0, 3)
          .map(
            (p) =>
              `<button class="mm-gi-link-chip is-prereq" type="button" data-mm-gi-focus="${p.id}">Lớp ${p.grade}: ${escapeHtml(p.title)}</button>`
          )
          .join('')
      : `<span class="mm-gi-none">Bài nền tảng mở đầu nhánh</span>`;

  const unlockHtml =
    unlocks.length > 0
      ? unlocks
          .slice(0, 3)
          .map(
            (u) =>
              `<button class="mm-gi-link-chip is-unlock" type="button" data-mm-gi-focus="${u.id}">Lớp ${u.grade}: ${escapeHtml(u.title)}</button>`
          )
          .join('')
      : `<span class="mm-gi-none">Chuyên đề đỉnh cao cuối nhánh</span>`;

  host.innerHTML = `
    <div class="mm-gi-head">
      <div class="mm-gi-badges">
        <span class="mm-gi-cat-pill" style="--gcat:${category.cssColor};">${escapeHtml(category.label)}</span>
        <span class="mm-gi-meta-pill">Lớp ${lesson.grade} &bull; ${escapeHtml(stage.stageLabel)}</span>
        <span class="mm-gi-meta-pill">${diffText}</span>
      </div>
      <div class="mm-gi-title">${escapeHtml(lesson.title)}</div>
    </div>
    <div class="mm-gi-formula">${renderMathTeX(lesson.formulaTeX)}</div>
    <div class="mm-gi-chain-sec">
      <div class="mm-gi-chain-lbl">Cần nắm trước (${prereqs.length}):</div>
      <div class="mm-gi-chain-list">${prereqHtml}</div>
    </div>
    <div class="mm-gi-chain-sec">
      <div class="mm-gi-chain-lbl">Mở khóa tiếp theo (${unlocks.length}):</div>
      <div class="mm-gi-chain-list">${unlockHtml}</div>
    </div>
    <div class="mm-gi-actions">
      <button id="btn-mm-gi-open" class="mm-btn-accent" type="button">Học &amp; Mô Phỏng (${formulaCount} CT)</button>
      <button id="btn-mm-gi-done" class="mm-btn-outline${isDone ? ' is-done' : ''}" type="button">${isDone ? 'Đã Hoàn Thành' : 'Đánh Dấu Xong'}</button>
    </div>
  `;

  host.querySelectorAll<HTMLButtonElement>('[data-mm-gi-focus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fid = btn.dataset.mmGiFocus;
      if (fid) focusLessonOnActiveGraph(fid);
    });
  });

  document.getElementById('btn-mm-gi-open')?.addEventListener('click', () => {
    toggleGraphOverlay(false);
    jumpToLessonById(lesson.id);
  });

  document.getElementById('btn-mm-gi-done')?.addEventListener('click', () => {
    toggleLessonCompleted(lesson.id);
    applyGraphFilter(false);
  });
}

function renderGraphCategoryChips(): void {
  const host = document.getElementById('mm-graph-cat-chips');
  if (!host) return;
  const counts = getGraphCategoryCounts();
  const chips = [
    { id: 'all', label: `Tất Cả (${counts.all ?? MASTER_MATH_LESSONS.length})`, cssColor: '#2563eb' },
    ...GRAPH_CATEGORIES.map((c) => ({
      id: c.id,
      label: `${c.label} (${counts[c.id] ?? 0})`,
      cssColor: c.cssColor,
    })),
  ];
  host.innerHTML = chips
    .map(
      (c) =>
        `<button class="mm-graph-chip${activeGraphCategory === c.id ? ' active' : ''}" type="button" data-mm-gcat="${c.id}" style="--gcat-col:${c.cssColor};">${escapeHtml(c.label)}</button>`
    )
    .join('');

  host.querySelectorAll<HTMLButtonElement>('[data-mm-gcat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeGraphCategory = btn.dataset.mmGcat || 'all';
      renderGraphCategoryChips();
      applyGraphFilter(true);
    });
  });
}

function renderGraphResultsList(matches: GraphSearchMatch[]): void {
  syncGraphProgressHeader(matches.length);
  const host = document.getElementById('mm-graph-results');
  if (!host) return;
  if (matches.length === 0) {
    host.innerHTML = `<div class="mm-empty-note">Không có chuyên đề nào khớp bộ lọc hiện tại.</div>`;
    return;
  }
  host.innerHTML = matches
    .slice(0, 80)
    .map((m) => {
      const isDone = completedLessonIds.has(m.lesson.id);
      const isSel = selectedGraphLessonId === m.lesson.id;
      return `
      <div class="mm-graph-res-item${isDone ? ' is-done' : ''}${isSel ? ' is-selected' : ''}" data-mm-gres-id="${m.lesson.id}">
        <button class="mm-graph-res-main" type="button" data-mm-gres-focus="${m.lesson.id}">
          <div class="mm-graph-res-top">
            <span class="mm-graph-res-dot" style="background:${isDone ? '#10b981' : m.categoryColor};"></span>
            <span class="mm-graph-res-meta">Lớp ${m.lesson.grade} &bull; ${escapeHtml(m.categoryLabel)}</span>
            <span class="mm-qs-ct">${m.formulaCount} CT</span>
          </div>
          <div class="mm-graph-res-title">${escapeHtml(m.lesson.title)}</div>
          ${m.matchedFormulaName ? `<div class="mm-qs-sub">CT: ${escapeHtml(m.matchedFormulaName)}</div>` : ''}
        </button>
        <button class="mm-graph-res-go" type="button" data-mm-gres-open="${m.lesson.id}" title="Mở ngay bài học này">Mở</button>
      </div>
    `;
    })
    .join('');

  host.querySelectorAll<HTMLButtonElement>('[data-mm-gres-focus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.dataset.mmGresFocus;
      if (lid) focusLessonOnActiveGraph(lid);
    });
  });

  host.querySelectorAll<HTMLButtonElement>('[data-mm-gres-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lid = btn.dataset.mmGresOpen;
      if (lid) {
        toggleGraphOverlay(false);
        jumpToLessonById(lid);
      }
    });
  });
}

function applyGraphFilter(autoFit = false): void {
  const matches = filterMathLearningLessons({
    categoryId: activeGraphCategory,
    query: activeGraphQuery,
    status: activeGraphStatus,
    tier: activeGraphTier,
    completedIds: completedLessonIds,
  });
  lastGraphMatches = matches;

  const recommended = pickNextRecommendedLesson(matches, completedLessonIds);
  if (
    !selectedGraphLessonId ||
    !matches.some((m) => m.lesson.id === selectedGraphLessonId)
  ) {
    selectedGraphLessonId =
      matches.find((m) => m.lesson.id === activeLesson.id)?.lesson.id ||
      recommended?.id ||
      matches[0]?.lesson.id ||
      '';
  }

  renderGraphResultsList(matches);
  renderGraphInspector();

  if (activeGraphView === 'graph3d') {
    const engine = ensureGraph3d();
    if (engine) {
      engine.setProgressState(completedLessonIds, selectedGraphLessonId);
      engine.setFilter(activeGraphCategory, matches);
    }
  } else {
    const map2d = ensureLearningMap2d();
    map2d?.render({
      layout: activeGraphView,
      matches,
      completedIds: completedLessonIds,
      selectedLessonId: selectedGraphLessonId,
      recommendedLessonId: recommended?.id || '',
      activeCategory: activeGraphCategory,
      autoFit,
    });
  }
}

function toggleGraphOverlay(force?: boolean): void {
  const overlay = document.getElementById('mm-graph-overlay');
  if (!overlay) return;
  const wantOpen = force !== undefined ? force : !graphOverlayOpen;
  graphOverlayOpen = wantOpen;
  overlay.style.display = wantOpen ? 'flex' : 'none';
  document.getElementById('btn-mm-graph-3d')?.classList.toggle('active', wantOpen);

  if (wantOpen) {
    const qsInp = document.getElementById('mm-quick-search-input') as HTMLInputElement | null;
    const gInp = document.getElementById('mm-graph-search-input') as HTMLInputElement | null;
    if (qsInp && gInp && qsInp.value.trim() && !gInp.value.trim()) {
      gInp.value = qsInp.value.trim();
      activeGraphQuery = gInp.value;
    }
    const drop = document.getElementById('mm-quick-search-dropdown');
    if (drop) drop.style.display = 'none';
    if (!selectedGraphLessonId) selectedGraphLessonId = activeLesson.id;
    renderGraphCategoryChips();
    syncGraphViewModeUi();
    requestAnimationFrame(() => {
      applyGraphFilter(true);
      gInp?.focus();
    });
  } else {
    graph3d?.setVisible(false);
  }
}

export function initMasterMathUi(deps: MasterMathUiDeps): void {
  depsRef = deps;
  if (initialized) return;
  initialized = true;

  if (!document.getElementById('master-math-modal')) {
    const host =
      document.getElementById('master-math-modal-host') || document.getElementById('app-ui');
    if (host) host.insertAdjacentHTML('beforeend', masterMathModalHtml);
  }

  const modal = getModal();
  if (!modal) return;

  try {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if(!savedTheme && document.documentElement.dataset.appTheme==='dark')activeTheme='dark';
    if (savedTheme === 'dark' || savedTheme === 'light') {
      activeTheme = savedTheme;
    }
  } catch {
    // keep default light
  }
  applyTheme(activeTheme);

  recall=createRecall(document.getElementById('mm-recall')!,MASTER_MATH_LESSONS,(lesson,idx)=>{
    if(idx<0){jumpToLessonById(lesson.id);setLeftSubTab('proof');return;}
    jumpToLessonFormula(lesson.id,idx);
    const toggle=document.getElementById('btn-mm-toggle-sheet')!;
    if(toggle.getAttribute('aria-expanded')!=='true')toggle.click();
    const drawer=document.getElementById('mm-sheet-proof-drawer-'+idx);
    if(drawer?.style.display==='none')document.querySelector<HTMLButtonElement>('[data-mm-sheet-proof="'+idx+'"]')?.click();
  },text=>studioLab?.ask(text));
  document.getElementById('mm-recall-now')!.onclick=()=>practiceFormula(activeLesson,-1);
  studioLab=initLab(document.getElementById('mm-pane-lab')!,{
    ai:deps.mathAi,
    topicName:topic=>MASTER_MATH_LESSONS.find(l=>l.id===topic)?.title,
    context:()=>{
      const current=activeSubFormulaSim;
      const entry=current?getLessonFormulaSheet(activeLesson)[current.idx]:null;
      return 'Lớp '+activeLesson.grade+' · '+activeLesson.title+'\n'+(entry?entry.name+' · '+entry.tex:activeLesson.formulaTeX);
    },
    activate:()=>setLeftSubTab('lab'),
    practice:topic=>{
      const lesson=MASTER_MATH_LESSONS.find(l=>l.id===topic);
      if(lesson&&!topic.startsWith('lab-')){jumpToLessonById(topic);practiceFormula(lesson,-1);return;}
      repeatTopic(topic);setLeftSubTab('examples');setExamplesMode('solver');
    },
    show:(sim,name)=>{
      stopSandboxAnimation();stopProofPlayback();
      const editing=['construction:','linked:'].some(prefix=>sim.sandboxVariant.startsWith(prefix)&&activeSubFormulaSim?.sim.sandboxVariant.startsWith(prefix));
      activeSubFormulaSim={idx:-1,name,sim};
      if(editing){redrawSandbox();return;}
      currentParams=Object.fromEntries(sim.params.map(p=>[p.key,p.defaultValue]));
      document.getElementById('mm-sandbox-hint')!.textContent=sim.sandboxHint;
      syncActiveSimBanner();renderParamSliders();syncDimBadgeAndCamera(true);redrawSandbox();
    },
  });
  document.getElementById('mm-ask')!.onclick=()=>{
    const q=activeSubTab==='examples'&&activeExamplesMode==='solver' ? 'Hãy kiểm tra bài làm của tôi.\n'+stepContext():'Giải thích từng bước công thức đang chọn, nêu điều kiện và một ví dụ.';
    studioLab?.ask(q);
  };
  document.getElementById('mm-current-practice')!.onclick=()=>{
    if(startLessonPractice(activeLesson.id)){setLeftSubTab('examples');setExamplesMode('solver');}
  };

  deps.makeDialogDraggable(modal, '#mm-modal-drag-handle', deps.syncHitboxToRust, {
    resizable: true,
    minWidth: 820,
    minHeight: 580,
    maxWidth: 1720,
    maxHeight: 1060,
    onHeaderDblClick: () => {
      if (isMinimized) {
        toggleMinimizedMode(false);
      } else {
        toggleExpandedMode();
      }
    },
  });

  document.getElementById('btn-mm-close')?.addEventListener('click', () => {
    toggleMasterMathModal(false);
  });

  document.getElementById('btn-mm-print-pdf')?.addEventListener('click', () => {
    exportFormulaSheetPdf();
  });

  const quickSearchInp = document.getElementById('mm-quick-search-input') as HTMLInputElement | null;
  quickSearchInp?.addEventListener('input', () => {
    renderQuickSearchDropdown(quickSearchInp.value);
  });
  quickSearchInp?.addEventListener('focus', () => {
    if (quickSearchInp.value.trim()) renderQuickSearchDropdown(quickSearchInp.value);
  });
  document.addEventListener('click', (ev) => {
    const wrap = document.getElementById('mm-quick-search-wrap');
    const drop = document.getElementById('mm-quick-search-dropdown');
    if (wrap && drop && !wrap.contains(ev.target as Node)) {
      drop.style.display = 'none';
    }
  });

  document.getElementById('btn-mm-graph-3d')?.addEventListener('click', () => {
    toggleGraphOverlay();
  });
  document.getElementById('btn-mm-graph-close')?.addEventListener('click', () => {
    toggleGraphOverlay(false);
  });
  document.getElementById('btn-mm-graph-reset')?.addEventListener('click', () => {
    activeGraphCategory = 'all';
    activeGraphStatus = 'all';
    activeGraphTier = 'all';
    activeGraphQuery = '';
    const gInp = document.getElementById('mm-graph-search-input') as HTMLInputElement | null;
    if (gInp) gInp.value = '';
    renderGraphCategoryChips();
    syncGraphViewModeUi();
    graph3d?.resetCamera();
    applyGraphFilter(true);
  });
  document.getElementById('btn-mm-graph-next-rec')?.addEventListener('click', () => {
    const rec = pickNextRecommendedLesson(lastGraphMatches, completedLessonIds);
    if (rec) focusLessonOnActiveGraph(rec.id);
  });
  document.getElementById('btn-mm-lmap-zoom-in')?.addEventListener('click', () => {
    learningMap2d?.zoomIn();
  });
  document.getElementById('btn-mm-lmap-zoom-out')?.addEventListener('click', () => {
    learningMap2d?.zoomOut();
  });
  document.getElementById('btn-mm-lmap-fit')?.addEventListener('click', () => {
    learningMap2d?.fitToView();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mm-gview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = (btn.dataset.mmGview as MathGraphViewMode) || 'map2d';
      if (next === activeGraphView) return;
      activeGraphView = next;
      syncGraphViewModeUi();
      applyGraphFilter(true);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mm-gstatus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeGraphStatus = (btn.dataset.mmGstatus as MathGraphStatusFilter) || 'all';
      syncGraphViewModeUi();
      applyGraphFilter(true);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mm-gtier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeGraphTier = (btn.dataset.mmGtier as MathGraphTierFilter) || 'all';
      syncGraphViewModeUi();
      applyGraphFilter(true);
    });
  });

  const graphSearchInp = document.getElementById('mm-graph-search-input') as HTMLInputElement | null;
  graphSearchInp?.addEventListener('input', () => {
    activeGraphQuery = graphSearchInp.value;
    applyGraphFilter(true);
  });

  document.getElementById('btn-mm-minimize')?.addEventListener('click', () => {
    toggleMinimizedMode();
  });

  document.getElementById('btn-mm-expand')?.addEventListener('click', () => {
    toggleExpandedMode();
  });

  document.getElementById('btn-mm-toggle-filters')?.addEventListener('click', () => {
    const drawer = document.getElementById('mm-filters-drawer');
    const chevron = document.getElementById('mm-filters-chevron');
    const btn = document.getElementById('btn-mm-toggle-filters');
    if (!drawer) return;
    const isOpen = drawer.style.display !== 'none';
    drawer.style.display = isOpen ? 'none' : 'flex';
    chevron?.classList.toggle('open', !isOpen);
    btn?.classList.toggle('active', !isOpen);
  });

  document.getElementById('btn-mm-toggle-pitfalls')?.addEventListener('click', () => {
    const card = document.getElementById('mm-pitfalls-card');
    const body = document.getElementById('mm-pitfalls-list');
    const chevron = document.getElementById('mm-pitfalls-chevron');
    const btn = document.getElementById('btn-mm-toggle-pitfalls');
    if (!body) return;
    const isOpen = body.style.display !== 'none';
    body.style.display = isOpen ? 'none' : 'flex';
    chevron?.classList.toggle('open', !isOpen);
    btn?.setAttribute('aria-expanded', String(!isOpen));
    if (!isOpen) {
      requestAnimationFrame(() => card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    }
  });

  document.getElementById('btn-mm-toggle-sheet')?.addEventListener('click', () => {
    const card = document.getElementById('mm-formula-sheet-card');
    const body = document.getElementById('mm-formula-sheet-body');
    const chevron = document.getElementById('mm-sheet-chevron');
    const btn = document.getElementById('btn-mm-toggle-sheet');
    if (!body) return;
    const isOpen = body.style.display !== 'none';
    body.style.display = isOpen ? 'none' : 'flex';
    chevron?.classList.toggle('open', !isOpen);
    btn?.setAttribute('aria-expanded', String(!isOpen));
    if (!isOpen) {
      requestAnimationFrame(() => card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    }
  });

  document.getElementById('btn-mm-topic-clear')?.addEventListener('click', () => {
    activeTopic = 'all';
    syncTopicUi();
    pickFirstMatchingLesson();
    renderCatalogPane();
  });

  document.getElementById('btn-mm-theme')?.addEventListener('click', () => {
    applyTheme(activeTheme === 'light' ? 'dark' : 'light');
  });

  window.addEventListener('app-theme-changed', (ev: Event) => {
    const detail = (ev as CustomEvent<{ resolved?: SandboxTheme; syncStudios?: boolean }>).detail;
    if (detail?.syncStudios && (detail.resolved === 'light' || detail.resolved === 'dark')) {
      applyTheme(detail.resolved);
    }
  });

  document.getElementById('btn-mm-duck-explain')?.addEventListener('click', () => {
    const ex = activeLesson.examples[0];
    const msg = `[MASTER MATH 3D • LỚP ${activeLesson.grade}] ${activeLesson.title}: ${lastResult.headline}. ${ex ? `${ex.title}: ${ex.resultText}.` : ''}`;
    fireAnimationTrigger('event', 'panel:master-math-modal', 'enter');
    depsRef?.speakMessage(msg);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mm-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tier = (btn.dataset.mmTier as MathLevelTier) || 'middle';
      activeTopic = 'all';
      activeTier = tier;
      const defaultGradeMap: Record<MathLevelTier, MathGrade> = {
        primary: 1,
        middle: 8,
        high: 10,
      };
      activeGrade = defaultGradeMap[tier];
      syncTierAndGrades();
      syncTopicUi();
      pickFirstMatchingLesson();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mm-branch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeBranch = (btn.dataset.mmBranch as BranchFilter) || 'all';
      syncFilterButtons();
      pickFirstMatchingLesson();
      renderCatalogPane();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mm-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeDifficulty = (btn.dataset.mmDiff as DifficultyFilter) || 'all';
      syncFilterButtons();
      pickFirstMatchingLesson();
      renderCatalogPane();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mm-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = (btn.dataset.mmSubtab as LeftSubTab) || 'formula';
      setLeftSubTab(tab);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mm-ex-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = (btn.dataset.mmExMode as ExamplesMode) || 'local';
      setExamplesMode(mode);
    });
  });

  initMathStepSolverBankPreload(() => {
    if (activeExamplesMode === 'solver') {
      const solverEl = document.getElementById('mm-ex-solver-view');
      if (solverEl) renderMathStepSolver(solverEl);
    }
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mm-cam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cam = (btn.dataset.mmCam as MathCameraPreset) || '3d';
      setCameraPreset(cam);
    });
  });

  const selectEl = document.getElementById('mm-lesson-select') as HTMLSelectElement | null;
  selectEl?.addEventListener('change', () => {
    const found = MASTER_MATH_LESSONS.find((x) => x.id === selectEl.value);
    if (found) selectLesson(found);
  });

  document.getElementById('btn-mm-prev-lesson')?.addEventListener('click', () => {
    const list = getFilteredLessonsForGrade();
    if (list.length <= 1) return;
    const idx = list.findIndex((x) => x.id === activeLesson.id);
    const nextIdx = (idx - 1 + list.length) % list.length;
    selectLesson(list[nextIdx]);
  });

  document.getElementById('btn-mm-next-lesson')?.addEventListener('click', () => {
    const list = getFilteredLessonsForGrade();
    if (list.length <= 1) return;
    const idx = list.findIndex((x) => x.id === activeLesson.id);
    const nextIdx = (idx + 1) % list.length;
    selectLesson(list[nextIdx]);
  });

  const searchInp = document.getElementById('mm-search-input') as HTMLInputElement | null;
  searchInp?.addEventListener('input', () => {
    searchQuery = searchInp.value;
    renderCatalogPane();
  });

  document.getElementById('btn-mm-animate')?.addEventListener('click', () => {
    toggleSandboxAnimation();
  });

  document.getElementById('btn-mm-proof-prev')?.addEventListener('click', () => {
    stopProofPlayback();
    applyProofStep(activeProofStep - 1, true);
  });

  document.getElementById('btn-mm-proof-next')?.addEventListener('click', () => {
    stopProofPlayback();
    applyProofStep(activeProofStep + 1, true);
  });

  document.getElementById('btn-mm-proof-play')?.addEventListener('click', () => {
    toggleProofPlayback();
  });

  document.getElementById('btn-mm-autorotate')?.addEventListener('click', () => {
    autoRotateOn = !autoRotateOn;
    document.getElementById('btn-mm-autorotate')?.classList.toggle('active', autoRotateOn);
    sandbox3d?.setAutoRotate(autoRotateOn);
  });

  document.getElementById('btn-mm-mark-done')?.addEventListener('click', () => {
    toggleLessonCompleted(activeLesson.id);
  });

  document.getElementById('btn-mm-copy-main-tex')?.addEventListener('click', (e) => {
    const tex = activeLesson.subFormulaTeX
      ? `${activeLesson.formulaTeX}  |  ${activeLesson.subFormulaTeX}`
      : activeLesson.formulaTeX;
    copyTexToClipboard(tex, e.currentTarget as HTMLElement | null);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mm-sheet-flt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSheetLevelFilter = (btn.dataset.mmSheetFlt as DifficultyFilter) || 'all';
      renderLessonContent();
    });
  });

  document.getElementById('btn-mm-sim-reset-lesson')?.addEventListener('click', () => {
    clearSubFormulaSim(true);
  });

  const focusModel=document.getElementById('mm-model-focus')!;
  focusModel.onclick=()=>{
    const wide=focusModel.closest('.mm-studio-body')!.classList.toggle('mm-wide-scene');
    focusModel.setAttribute('aria-pressed',String(wide));
    focusModel.title=wide?'Thu gọn mô hình':'Phóng rộng mô hình';
    focusModel.setAttribute('aria-label',focusModel.title);
  };
  document.getElementById('mm-model-compare')!.onclick=()=>{
    stopSandboxAnimation();
    currentParams.compare=currentParams.compare?0:1;
    syncDimBadgeAndCamera(true);
    redrawSandbox();
  };
  document.getElementById('btn-mm-reset')?.addEventListener('click', () => {
    stopSandboxAnimation();
    const subEl = document.getElementById('mm-modal-subtitle');
    if (subEl) {
      subEl.textContent = `${MASTER_MATH_LESSONS.length} Chuyên đề 2D/3D • ${getTotalFormulaCount(MASTER_MATH_LESSONS)} Công thức (Lớp 1–12 & HSG Quốc Tế)`;
    }
    if (activeSubFormulaSim) {
      const sim = activeSubFormulaSim.sim;
      currentParams = {};
      for (const p of sim.params) {
        currentParams[p.key] = sim.preset[p.key] !== undefined ? sim.preset[p.key] : p.defaultValue;
      }
      syncSliderDomValues();
      setCameraPreset(sim.defaultCamera);
      redrawSandbox();
      return;
    }
    resetParamsForLesson(activeLesson);
    syncSliderDomValues();
    setCameraPreset(activeLesson.defaultCamera || '3d');
    redrawSandbox();
  });

  window.addEventListener('keydown', (e) => {
    if (!isMasterMathModalOpen()) return;
    if (e.key === 'Escape') {
      if(!graphOverlayOpen&&focusModel.getAttribute('aria-pressed')==='true'){
        focusModel.click();return;
      }
      if (graphOverlayOpen) {
        toggleGraphOverlay(false);
        return;
      }
      toggleMasterMathModal(false);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const inp = document.getElementById(graphOverlayOpen ? 'mm-graph-search-input' : 'mm-quick-search-input') as HTMLInputElement | null;
      inp?.focus();
      inp?.select();
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowRight') {
      if (activeSubTab === 'proof') {
        stopProofPlayback();
        applyProofStep(activeProofStep + 1, true);
      } else {
        document.getElementById('btn-mm-next-lesson')?.click();
      }
    } else if (e.key === 'ArrowLeft') {
      if (activeSubTab === 'proof') {
        stopProofPlayback();
        applyProofStep(activeProofStep - 1, true);
      } else {
        document.getElementById('btn-mm-prev-lesson')?.click();
      }
    }
  });

  const subEl = document.getElementById('mm-modal-subtitle');
  if (subEl) {
    subEl.textContent = `${MASTER_MATH_LESSONS.length} Chuyên đề 2D/3D • ${getTotalFormulaCount(MASTER_MATH_LESSONS)} Công thức (Lớp 1–12 & HSG Quốc Tế)`;
  }
  const bankCountEl = document.getElementById('mm-bank-tab-count');
  if (bankCountEl) {
    bankCountEl.textContent = String(OLYMPIAD_PROBLEM_BANK.length);
  }

  loadImoProgress();
  loadPracticeScores();
  loadBankSrs();
  resetParamsForLesson(activeLesson);
  renderTopicStrip();
  syncTierAndGrades();
  syncTopicUi();
  syncFilterButtons();
  setLeftSubTab(activeSubTab);
  renderLessonPicker();
  renderLessonContent();
  renderProofPane();
  renderRoadmapPane();
  renderCatalogPane();
  renderProblemBankAll();
  renderParamSliders();
}

export function toggleMasterMathModal(force?: boolean): void {
  const modal = getModal();
  if (!modal || !depsRef) return;
  const wantOpen = force !== undefined ? force : !isMasterMathModalOpen();

  if (wantOpen) {
    depsRef.closeOthers();
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    if (isMinimized) {
      toggleMinimizedMode(false);
    }
    positionModalInitially(modal);
    document.getElementById('dock-btn-master-math')?.classList.add('active');
    fireAnimationTrigger('event', 'panel:master-math-modal', 'enter');
    requestAnimationFrame(() => {
      const engine = ensureSandbox3d();
      engine?.setVisible(true);
      syncDimBadgeAndCamera(true);
      redrawSandbox();
      depsRef?.syncHitboxToRust(true);
    });
  } else {
    stopSandboxAnimation();
    stopProofPlayback();
    stopMockTimer();
    studioLab?.stop();
    toggleGraphOverlay(false);
    sandbox3d?.setVisible(false);
    modal.classList.add('hidden');
    modal.style.display = 'none';
    document.getElementById('dock-btn-master-math')?.classList.remove('active');
    depsRef.syncHitboxToRust(true);
  }
}
