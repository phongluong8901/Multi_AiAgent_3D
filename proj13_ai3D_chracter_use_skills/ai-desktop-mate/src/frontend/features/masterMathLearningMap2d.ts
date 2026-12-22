/**
 * Interactive 2D Learning Roadmap & Knowledge Mindmap Engine for Master Math Studio.
 * Renders all 161 lessons & 1,256+ formulas as a structured, pannable, zoomable
 * study diagram (Sơ đồ học tập) in two learning layouts:
 *  - 'map2d': 4-Stage Progressive Skill Tree (Tiểu học 1-5 -> THCS 6-9 -> THPT 10-12 -> Olympic/IMO & STEM)
 *    with directed prerequisite->unlock cubic Bezier SVG dependency edges & live chain highlighting.
 *  - 'tree2d': 13-Branch Knowledge Swimlane Mindmap with per-branch mastery bars and horizontal flow.
 * Strictly zero emojis.
 */

import {
  MASTER_MATH_LESSONS,
  getLessonFormulaCount,
  getLessonFormulaSheet,
  type MathLessonItem,
} from './masterMathCurriculum';
import {
  GRAPH_CATEGORIES,
  classifyLessonCategories,
  type GraphCategoryDef,
  type GraphSearchMatch,
} from './masterMathGraph3d';

export type MathGraphViewMode = 'map2d' | 'tree2d' | 'graph3d';
export type MathGraphStatusFilter = 'all' | 'todo' | 'done';
export type MathGraphTierFilter = 'all' | 'primary' | 'middle' | 'high' | 'olympiad';

export interface MathLessonStageMeta {
  stageIndex: 0 | 1 | 2 | 3;
  stageId: Exclude<MathGraphTierFilter, 'all'>;
  stageLabel: string;
}

export interface MathLearningChainInfo {
  lesson: MathLessonItem;
  category: GraphCategoryDef;
  stage: MathLessonStageMeta;
  formulaCount: number;
  prereqs: MathLessonItem[];
  unlocks: MathLessonItem[];
  matchedFormulaName?: string;
}

interface IndexedLessonRecord {
  lesson: MathLessonItem;
  primaryCat: string;
  allCats: Set<string>;
  category: GraphCategoryDef;
  stage: MathLessonStageMeta;
  formulaCount: number;
  searchHay: string;
  sheetEntries: Array<{ name: string; tex: string; note?: string }>;
  prereqIds: string[];
  unlockIds: string[];
}

interface PlacedNodeBox {
  rec: IndexedLessonRecord;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface EdgeSpec {
  fromId: string;
  toId: string;
  color: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const STAGE_DEFS: Array<{
  index: 0 | 1 | 2 | 3;
  id: Exclude<MathGraphTierFilter, 'all'>;
  title: string;
  subtitle: string;
  color: string;
}> = [
  {
    index: 0,
    id: 'primary',
    title: 'Nền Tảng Tiểu Học',
    subtitle: 'Lớp 1 - 5 • Số học & Hình trực quan',
    color: '#10b981',
  },
  {
    index: 1,
    id: 'middle',
    title: 'Trọng Tâm THCS',
    subtitle: 'Lớp 6 - 9 • Đại số & Hình phẳng',
    color: '#0ea5e9',
  },
  {
    index: 2,
    id: 'high',
    title: 'Bứt Phá THPT & ĐH',
    subtitle: 'Lớp 10 - 12 • Giải tích, Oxyz & Xác suất',
    color: '#8b5cf6',
  },
  {
    index: 3,
    id: 'olympiad',
    title: 'Olympic / IMO & STEM AI',
    subtitle: 'Bất đẳng thức, Số học nâng cao & AI Math',
    color: '#f59e0b',
  },
];

function escapeHtml(s: string): string {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveLessonStage(lesson: MathLessonItem): MathLessonStageMeta {
  const idLow = lesson.id.toLowerCase();
  if (
    lesson.difficulty === 'olympiad' ||
    idLow.includes('stem-') ||
    idLow.includes('imo-')
  ) {
    return { stageIndex: 3, stageId: 'olympiad', stageLabel: 'Olympic / STEM' };
  }
  if (lesson.grade <= 5) {
    return { stageIndex: 0, stageId: 'primary', stageLabel: 'Tiểu học' };
  }
  if (lesson.grade <= 9) {
    return { stageIndex: 1, stageId: 'middle', stageLabel: 'THCS' };
  }
  return { stageIndex: 2, stageId: 'high', stageLabel: 'THPT' };
}

function difficultyRank(diff: MathLessonItem['difficulty']): number {
  if (diff === 'basic') return 0;
  if (diff === 'advanced') return 1;
  return 2;
}

let cachedIndex: Map<string, IndexedLessonRecord> | null = null;
let cachedList: IndexedLessonRecord[] | null = null;

function ensureLearningIndex(): {
  map: Map<string, IndexedLessonRecord>;
  list: IndexedLessonRecord[];
} {
  if (cachedIndex && cachedList) {
    return { map: cachedIndex, list: cachedList };
  }
  const catMap = new Map(GRAPH_CATEGORIES.map((c) => [c.id, c]));
  const map = new Map<string, IndexedLessonRecord>();
  const list: IndexedLessonRecord[] = [];
  const byCategory = new Map<string, IndexedLessonRecord[]>();

  for (const lesson of MASTER_MATH_LESSONS) {
    const cls = classifyLessonCategories(lesson);
    const category = catMap.get(cls.primary) || GRAPH_CATEGORIES[0];
    const stage = resolveLessonStage(lesson);
    const sheetEntries = getLessonFormulaSheet(lesson);
    const searchHay = `${lesson.title} lop ${lesson.grade} ${lesson.branchSubLabel} ${lesson.formulaTeX} ${stage.stageLabel} ${category.label} ${sheetEntries
      .map((e) => `${e.name} ${e.tex} ${e.note || ''}`)
      .join(' ')}`.toLowerCase();

    const rec: IndexedLessonRecord = {
      lesson,
      primaryCat: cls.primary,
      allCats: cls.all,
      category,
      stage,
      formulaCount: getLessonFormulaCount(lesson),
      searchHay,
      sheetEntries,
      prereqIds: [],
      unlockIds: [],
    };
    map.set(lesson.id, rec);
    list.push(rec);
    if (!byCategory.has(cls.primary)) byCategory.set(cls.primary, []);
    byCategory.get(cls.primary)!.push(rec);
  }

  // Build directed prerequisite -> unlock edges within each semantic knowledge branch
  byCategory.forEach((group) => {
    group.sort((a, b) => {
      if (a.stage.stageIndex !== b.stage.stageIndex) {
        return a.stage.stageIndex - b.stage.stageIndex;
      }
      if (a.lesson.grade !== b.lesson.grade) {
        return a.lesson.grade - b.lesson.grade;
      }
      return difficultyRank(a.lesson.difficulty) - difficultyRank(b.lesson.difficulty);
    });

    // Bucket by stage inside the category to wire clean forward progression chains
    const stageBuckets: IndexedLessonRecord[][] = [[], [], [], []];
    group.forEach((rec) => stageBuckets[rec.stage.stageIndex].push(rec));

    // Link consecutive lessons within same stage (when grade increases) and across stages
    for (let s = 0; s < 4; s++) {
      const curBucket = stageBuckets[s];
      if (curBucket.length === 0) continue;

      // Intra-stage chain for lessons of strictly rising grade within same category
      for (let i = 1; i < curBucket.length; i++) {
        const prev = curBucket[i - 1];
        const curr = curBucket[i];
        if (prev.lesson.grade < curr.lesson.grade || i <= 2) {
          if (!curr.prereqIds.includes(prev.lesson.id)) curr.prereqIds.push(prev.lesson.id);
          if (!prev.unlockIds.includes(curr.lesson.id)) prev.unlockIds.push(curr.lesson.id);
        }
      }

      // Cross-stage bridge to the next non-empty higher stage in this branch
      let nextStage = s + 1;
      while (nextStage < 4 && stageBuckets[nextStage].length === 0) nextStage += 1;
      if (nextStage < 4) {
        const nextBucket = stageBuckets[nextStage];
        const anchor = curBucket[curBucket.length - 1];
        const targets = nextBucket.slice(0, Math.min(3, nextBucket.length));
        targets.forEach((tgt) => {
          if (!tgt.prereqIds.includes(anchor.lesson.id)) tgt.prereqIds.push(anchor.lesson.id);
          if (!anchor.unlockIds.includes(tgt.lesson.id)) anchor.unlockIds.push(tgt.lesson.id);
        });
      }
    }
  });

  cachedIndex = map;
  cachedList = list;
  return { map, list };
}

export function getLessonLearningChain(lessonId: string): MathLearningChainInfo | null {
  const { map } = ensureLearningIndex();
  const rec = map.get(lessonId);
  if (!rec) return null;
  const prereqs = rec.prereqIds
    .map((id) => map.get(id)?.lesson)
    .filter((x): x is MathLessonItem => Boolean(x));
  const unlocks = rec.unlockIds
    .map((id) => map.get(id)?.lesson)
    .filter((x): x is MathLessonItem => Boolean(x));
  return {
    lesson: rec.lesson,
    category: rec.category,
    stage: rec.stage,
    formulaCount: rec.formulaCount,
    prereqs,
    unlocks,
  };
}

export function filterMathLearningLessons(opts: {
  categoryId: string;
  query: string;
  status: MathGraphStatusFilter;
  tier: MathGraphTierFilter;
  completedIds: Set<string>;
}): GraphSearchMatch[] {
  const { list } = ensureLearningIndex();
  const cat = opts.categoryId || 'all';
  const q = opts.query.trim().toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);

  const out: GraphSearchMatch[] = [];
  for (const rec of list) {
    if (cat !== 'all' && !rec.allCats.has(cat)) continue;
    if (opts.tier !== 'all' && rec.stage.stageId !== opts.tier) continue;
    const isDone = opts.completedIds.has(rec.lesson.id);
    if (opts.status === 'done' && !isDone) continue;
    if (opts.status === 'todo' && isDone) continue;
    if (tokens.length > 0 && !tokens.every((tk) => rec.searchHay.includes(tk))) continue;

    const matchedSub =
      tokens.length > 0
        ? rec.sheetEntries.find((e) => {
            const eh = `${e.name} ${e.tex}`.toLowerCase();
            return tokens.every((tk) => eh.includes(tk));
          })
        : undefined;

    out.push({
      lesson: rec.lesson,
      categoryId: rec.category.id,
      categoryLabel: rec.category.label,
      categoryColor: rec.category.cssColor,
      formulaCount: rec.formulaCount,
      matchedFormulaName: matchedSub?.name,
    });
  }

  return out.sort((a, b) => {
    const sa = resolveLessonStage(a.lesson).stageIndex;
    const sb = resolveLessonStage(b.lesson).stageIndex;
    if (sa !== sb) return sa - sb;
    if (a.lesson.grade !== b.lesson.grade) return a.lesson.grade - b.lesson.grade;
    return difficultyRank(a.lesson.difficulty) - difficultyRank(b.lesson.difficulty);
  });
}

export function getGraphCategoryCounts(): Record<string, number> {
  const { list } = ensureLearningIndex();
  const counts: Record<string, number> = { all: list.length };
  GRAPH_CATEGORIES.forEach((c) => {
    counts[c.id] = 0;
  });
  for (const rec of list) {
    rec.allCats.forEach((cid) => {
      if (counts[cid] !== undefined) counts[cid] += 1;
    });
  }
  return counts;
}

export function pickNextRecommendedLesson(
  matches: GraphSearchMatch[],
  completedIds: Set<string>
): MathLessonItem | null {
  const pool = matches.length > 0 ? matches.map((m) => m.lesson) : MASTER_MATH_LESSONS;
  const todo = pool
    .filter((l) => !completedIds.has(l.id))
    .sort((a, b) => {
      const sa = resolveLessonStage(a).stageIndex;
      const sb = resolveLessonStage(b).stageIndex;
      if (sa !== sb) return sa - sb;
      if (a.grade !== b.grade) return a.grade - b.grade;
      return difficultyRank(a.difficulty) - difficultyRank(b.difficulty);
    });
  return todo[0] || pool[0] || null;
}

export class MasterMathLearningMap2D {
  private viewport: HTMLElement;
  private worldEl: HTMLDivElement;
  private svgEl: SVGSVGElement;
  private nodesLayerEl: HTMLDivElement;

  private layoutMode: 'map2d' | 'tree2d' = 'map2d';
  private scale = 0.88;
  private panX = 24;
  private panY = 20;
  private worldW = 1360;
  private worldH = 920;

  private isPanning = false;
  private panStartX = 0;
  private panStartY = 0;
  private panOriginX = 0;
  private panOriginY = 0;

  private placedMap = new Map<string, PlacedNodeBox>();
  private edges: EdgeSpec[] = [];
  private selectedLessonId = '';
  private hoveredLessonId = '';
  private recommendedLessonId = '';
  private completedIds = new Set<string>();

  private onSelectLesson?: (lesson: MathLessonItem, openImmediately: boolean) => void;
  private onZoomChange?: (pct: number) => void;

  constructor(
    viewport: HTMLElement,
    callbacks: {
      onSelectLesson?: (lesson: MathLessonItem, openImmediately: boolean) => void;
      onZoomChange?: (pct: number) => void;
    }
  ) {
    this.viewport = viewport;
    this.onSelectLesson = callbacks.onSelectLesson;
    this.onZoomChange = callbacks.onZoomChange;

    this.viewport.innerHTML = '';
    this.worldEl = document.createElement('div');
    this.worldEl.className = 'mm-lmap-world';

    this.svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svgEl.setAttribute('class', 'mm-lmap-svg');

    this.nodesLayerEl = document.createElement('div');
    this.nodesLayerEl.className = 'mm-lmap-nodes';

    this.worldEl.appendChild(this.svgEl);
    this.worldEl.appendChild(this.nodesLayerEl);
    this.viewport.appendChild(this.worldEl);

    this.bindPanZoom();
  }

  private bindPanZoom(): void {
    this.viewport.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement)?.closest('.mm-lmap-node, button')) return;
      this.isPanning = true;
      this.panStartX = ev.clientX;
      this.panStartY = ev.clientY;
      this.panOriginX = this.panX;
      this.panOriginY = this.panY;
      this.viewport.classList.add('is-panning');
    });

    window.addEventListener('pointermove', (ev) => {
      if (!this.isPanning) return;
      this.panX = this.panOriginX + (ev.clientX - this.panStartX);
      this.panY = this.panOriginY + (ev.clientY - this.panStartY);
      this.applyTransform();
    });

    window.addEventListener('pointerup', () => {
      if (!this.isPanning) return;
      this.isPanning = false;
      this.viewport.classList.remove('is-panning');
    });

    this.viewport.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        const rect = this.viewport.getBoundingClientRect();
        const mx = ev.clientX - rect.left;
        const my = ev.clientY - rect.top;
        const factor = ev.deltaY < 0 ? 1.12 : 0.89;
        this.zoomAroundPoint(this.scale * factor, mx, my);
      },
      { passive: false }
    );
  }

  private zoomAroundPoint(nextScaleRaw: number, vx: number, vy: number): void {
    const nextScale = Math.max(0.42, Math.min(1.65, nextScaleRaw));
    const wx = (vx - this.panX) / this.scale;
    const wy = (vy - this.panY) / this.scale;
    this.scale = nextScale;
    this.panX = vx - wx * this.scale;
    this.panY = vy - wy * this.scale;
    this.applyTransform();
  }

  private applyTransform(): void {
    this.worldEl.style.transform = `translate3d(${Math.round(this.panX)}px, ${Math.round(this.panY)}px, 0) scale(${this.scale.toFixed(3)})`;
    this.onZoomChange?.(Math.round(this.scale * 100));
  }

  public zoomIn(): void {
    const rect = this.viewport.getBoundingClientRect();
    this.zoomAroundPoint(this.scale * 1.18, rect.width / 2, rect.height / 2);
  }

  public zoomOut(): void {
    const rect = this.viewport.getBoundingClientRect();
    this.zoomAroundPoint(this.scale * 0.84, rect.width / 2, rect.height / 2);
  }

  public fitToView(): void {
    const rect = this.viewport.getBoundingClientRect();
    const vw = Math.max(360, rect.width || 740);
    const vh = Math.max(260, rect.height || 520);
    // Fit comfortably horizontally so cards stay super readable (min 0.72x scale)
    const fitW = (vw - 32) / Math.max(1, this.worldW);
    const fitH = (vh - 32) / Math.max(1, this.worldH);
    this.scale = Math.max(0.68, Math.min(1.02, Math.max(fitW, Math.min(fitW, fitH))));
    this.panX = Math.max(16, (vw - this.worldW * this.scale) / 2);
    this.panY = 16;
    this.applyTransform();
  }

  public focusLesson(lessonId: string): void {
    const box = this.placedMap.get(lessonId);
    if (!box) return;
    this.selectedLessonId = lessonId;
    const rect = this.viewport.getBoundingClientRect();
    const vw = Math.max(360, rect.width || 740);
    const vh = Math.max(260, rect.height || 520);
    this.scale = Math.max(0.92, Math.min(1.12, this.scale));
    this.panX = vw / 2 - (box.x + box.w / 2) * this.scale;
    this.panY = vh / 2 - (box.y + box.h / 2) * this.scale;
    this.applyTransform();
    this.updateSelectionVisuals();
  }

  public render(opts: {
    layout: 'map2d' | 'tree2d';
    matches: GraphSearchMatch[];
    completedIds: Set<string>;
    selectedLessonId: string;
    recommendedLessonId: string;
    activeCategory?: string;
    autoFit?: boolean;
  }): void {
    this.layoutMode = opts.layout;
    this.completedIds = new Set(opts.completedIds);
    this.selectedLessonId = opts.selectedLessonId;
    this.recommendedLessonId = opts.recommendedLessonId;

    const { map } = ensureLearningIndex();
    const records = opts.matches
      .map((m) => map.get(m.lesson.id))
      .filter((x): x is IndexedLessonRecord => Boolean(x));

    this.placedMap.clear();
    this.edges = [];
    this.nodesLayerEl.innerHTML = '';

    if (records.length === 0) {
      this.svgEl.innerHTML = '';
      this.nodesLayerEl.innerHTML = `<div class="mm-lmap-empty">Không có chuyên đề nào khớp bộ lọc hiện tại. Thử chọn "Tất cả" hoặc xóa từ khóa tìm kiếm.</div>`;
      this.worldW = 720;
      this.worldH = 360;
      this.worldEl.style.width = `${this.worldW}px`;
      this.worldEl.style.height = `${this.worldH}px`;
      this.fitToView();
      return;
    }

    if (this.layoutMode === 'map2d') {
      this.buildStageRoadmapLayout(records);
    } else {
      this.buildBranchMindmapLayout(records, opts.activeCategory || 'all');
    }

    this.worldEl.style.width = `${this.worldW}px`;
    this.worldEl.style.height = `${this.worldH}px`;
    this.svgEl.setAttribute('width', String(this.worldW));
    this.svgEl.setAttribute('height', String(this.worldH));
    this.svgEl.setAttribute('viewBox', `0 0 ${this.worldW} ${this.worldH}`);

    this.renderSvgEdges();
    this.updateSelectionVisuals();
    if (opts.autoFit) {
      this.fitToView();
    } else {
      this.applyTransform();
    }
  }

  private buildStageRoadmapLayout(records: IndexedLessonRecord[]): void {
    const colW = 266;
    const colGap = 56;
    const cardW = 242;
    const cardH = 68;
    const cardGapY = 12;
    const headerH = 74;
    const padX = 24;
    const padY = 18;

    const buckets: IndexedLessonRecord[][] = [[], [], [], []];
    records.forEach((r) => buckets[r.stage.stageIndex].push(r));

    const activeStages = STAGE_DEFS.filter((st) => buckets[st.index].length > 0);
    let maxColH = 360;

    activeStages.forEach((st, colIdx) => {
      const colItems = buckets[st.index];
      const colX = padX + colIdx * (colW + colGap);
      const doneCount = colItems.filter((r) => this.completedIds.has(r.lesson.id)).length;
      const pct = colItems.length > 0 ? Math.round((doneCount / colItems.length) * 100) : 0;

      // Stage column backdrop + sticky header card
      const colH = headerH + colItems.length * (cardH + cardGapY) + 22;
      if (colH > maxColH) maxColH = colH;

      const colBg = document.createElement('div');
      colBg.className = 'mm-lmap-stage-col';
      colBg.style.cssText = `left:${colX}px;top:${padY}px;width:${colW}px;height:${colH}px;--stage-col:${st.color};`;
      colBg.innerHTML = `
        <div class="mm-lmap-stage-head">
          <div class="mm-lmap-stage-top">
            <span class="mm-lmap-stage-num">BƯỚC ${st.index + 1}</span>
            <span class="mm-lmap-stage-stat">${doneCount}/${colItems.length} bài (${pct}%)</span>
          </div>
          <div class="mm-lmap-stage-title">${escapeHtml(st.title)}</div>
          <div class="mm-lmap-stage-sub">${escapeHtml(st.subtitle)}</div>
          <div class="mm-lmap-stage-bar"><div class="mm-lmap-stage-fill" style="width:${pct}%;"></div></div>
        </div>
      `;
      this.nodesLayerEl.appendChild(colBg);

      colItems.forEach((rec, rowIdx) => {
        const nx = colX + 12;
        const ny = padY + headerH + 14 + rowIdx * (cardH + cardGapY);
        const box: PlacedNodeBox = { rec, x: nx, y: ny, w: cardW, h: cardH };
        this.placedMap.set(rec.lesson.id, box);
        this.nodesLayerEl.appendChild(this.createNodeCard(box));
      });
    });

    // Compute visible directed edges between placed nodes
    this.placedMap.forEach((fromBox) => {
      fromBox.rec.unlockIds.forEach((toId) => {
        const toBox = this.placedMap.get(toId);
        if (!toBox) return;
        const sameCol = Math.abs(fromBox.x - toBox.x) < 20;
        if (sameCol) {
          this.edges.push({
            fromId: fromBox.rec.lesson.id,
            toId,
            color: fromBox.rec.category.cssColor,
            x1: fromBox.x + fromBox.w / 2,
            y1: fromBox.y + fromBox.h,
            x2: toBox.x + toBox.w / 2,
            y2: toBox.y,
          });
        } else {
          this.edges.push({
            fromId: fromBox.rec.lesson.id,
            toId,
            color: fromBox.rec.category.cssColor,
            x1: fromBox.x + fromBox.w,
            y1: fromBox.y + fromBox.h / 2,
            x2: toBox.x,
            y2: toBox.y + toBox.h / 2,
          });
        }
      });
    });

    this.worldW = Math.max(760, padX * 2 + activeStages.length * colW + Math.max(0, activeStages.length - 1) * colGap);
    this.worldH = maxColH + padY * 2;
  }

  private buildBranchMindmapLayout(records: IndexedLessonRecord[], activeCategory: string): void {
    const byCat = new Map<string, IndexedLessonRecord[]>();
    if (activeCategory && activeCategory !== 'all') {
      byCat.set(activeCategory, records);
    } else {
      // Include every lesson in ALL its semantic branches (so Chu vi, Diện tích, Thể tích show every shape!)
      records.forEach((r) => {
        r.allCats.forEach((cid) => {
          if (!byCat.has(cid)) byCat.set(cid, []);
          byCat.get(cid)!.push(r);
        });
      });
    }

    const padX = 24;
    const padY = 18;
    const hubW = 216;
    const cardW = 224;
    const cardH = 66;
    const gapX = 26;
    const laneGapY = 18;
    let curY = padY;
    let maxW = 920;

    GRAPH_CATEGORIES.forEach((cat) => {
      const items = byCat.get(cat.id);
      if (!items || items.length === 0) return;

      const doneCnt = items.filter((r) => this.completedIds.has(r.lesson.id)).length;
      const pct = Math.round((doneCnt / items.length) * 100);
      const laneH = cardH + 26;
      const laneW = hubW + 34 + items.length * (cardW + gapX) + 16;
      if (laneW + padX * 2 > maxW) maxW = laneW + padX * 2;

      const laneEl = document.createElement('div');
      laneEl.className = 'mm-lmap-lane';
      laneEl.style.cssText = `left:${padX}px;top:${curY}px;width:${laneW}px;height:${laneH}px;--lane-col:${cat.cssColor};`;
      laneEl.innerHTML = `
        <div class="mm-lmap-lane-hub">
          <div class="mm-lmap-lane-title">${escapeHtml(cat.label)}</div>
          <div class="mm-lmap-lane-stat">${doneCnt}/${items.length} bài &bull; ${pct}%</div>
          <div class="mm-lmap-stage-bar"><div class="mm-lmap-stage-fill" style="width:${pct}%;background:${cat.cssColor};"></div></div>
        </div>
      `;
      this.nodesLayerEl.appendChild(laneEl);

      let prevBox: PlacedNodeBox | null = null;
      items.forEach((rec, idx) => {
        const nx = padX + hubW + 34 + idx * (cardW + gapX);
        const ny = curY + 13;
        const box: PlacedNodeBox = { rec, x: nx, y: ny, w: cardW, h: cardH };
        if (!this.placedMap.has(rec.lesson.id)) {
          this.placedMap.set(rec.lesson.id, box);
        }
        this.nodesLayerEl.appendChild(this.createNodeCard(box));

        if (prevBox) {
          this.edges.push({
            fromId: prevBox.rec.lesson.id,
            toId: rec.lesson.id,
            color: cat.cssColor,
            x1: prevBox.x + prevBox.w,
            y1: prevBox.y + prevBox.h / 2,
            x2: box.x,
            y2: box.y + box.h / 2,
          });
        }
        prevBox = box;
      });

      curY += laneH + laneGapY;
    });

    this.worldW = maxW;
    this.worldH = Math.max(420, curY + padY);
  }

  private createNodeCard(box: PlacedNodeBox): HTMLButtonElement {
    const { rec } = box;
    const isDone = this.completedIds.has(rec.lesson.id);
    const isNext = this.recommendedLessonId === rec.lesson.id && !isDone;
    const diffLabel =
      rec.lesson.difficulty === 'olympiad'
        ? 'IMO'
        : rec.lesson.difficulty === 'advanced'
          ? 'Nâng cao'
          : 'Cơ bản';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mm-lmap-node${isDone ? ' is-done' : ''}${isNext ? ' is-recommended' : ''}`;
    btn.dataset.lessonId = rec.lesson.id;
    btn.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;--node-col:${rec.category.cssColor};`;

    const statusIcon = isDone
      ? `<span class="mm-lmap-status done" title="Đã hoàn thành"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg></span>`
      : isNext
        ? `<span class="mm-lmap-status next" title="Đề xuất học tiếp"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg></span>`
        : `<span class="mm-lmap-status todo"></span>`;

    btn.innerHTML = `
      <div class="mm-lmap-node-top">
        ${statusIcon}
        <span class="mm-lmap-node-grade">Lớp ${rec.lesson.grade}</span>
        <span class="mm-lmap-node-cat">${escapeHtml(rec.category.label)}</span>
        <span class="mm-lmap-node-ct">${rec.formulaCount} CT</span>
      </div>
      <div class="mm-lmap-node-title">${escapeHtml(rec.lesson.title)}</div>
      <div class="mm-lmap-node-foot">
        <span>${diffLabel}</span>
        ${isNext ? '<span class="mm-lmap-next-tag">Học tiếp</span>' : ''}
      </div>
    `;

    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.selectedLessonId = rec.lesson.id;
      this.updateSelectionVisuals();
      this.onSelectLesson?.(rec.lesson, false);
    });

    btn.addEventListener('dblclick', (ev) => {
      ev.stopPropagation();
      this.onSelectLesson?.(rec.lesson, true);
    });

    btn.addEventListener('pointerenter', () => {
      this.hoveredLessonId = rec.lesson.id;
      this.updateSelectionVisuals();
    });

    btn.addEventListener('pointerleave', () => {
      if (this.hoveredLessonId === rec.lesson.id) {
        this.hoveredLessonId = '';
        this.updateSelectionVisuals();
      }
    });

    return btn;
  }

  private renderSvgEdges(): void {
    const defs = `
      <defs>
        <marker id="mm-arrow-base" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(148,163,184,0.5)"></path>
        </marker>
        <marker id="mm-arrow-prereq" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b"></path>
        </marker>
        <marker id="mm-arrow-unlock" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#10b981"></path>
        </marker>
      </defs>
    `;

    const paths = this.edges
      .map((e) => {
        const dx = Math.abs(e.x2 - e.x1);
        const dy = Math.abs(e.y2 - e.y1);
        let d = '';
        if (dx < 20) {
          // Vertical flow inside same stage column
          const c = Math.max(14, dy * 0.45);
          d = `M ${e.x1} ${e.y1} C ${e.x1} ${e.y1 + c}, ${e.x2} ${e.y2 - c}, ${e.x2} ${e.y2}`;
        } else {
          // Smooth horizontal S-curve across stages or lane
          const c = Math.max(24, dx * 0.48);
          d = `M ${e.x1} ${e.y1} C ${e.x1 + c} ${e.y1}, ${e.x2 - c} ${e.y2}, ${e.x2} ${e.y2}`;
        }
        return `<path class="mm-lmap-edge" data-from="${e.fromId}" data-to="${e.toId}" d="${d}" stroke="${e.color}" marker-end="url(#mm-arrow-base)"></path>`;
      })
      .join('');

    this.svgEl.innerHTML = defs + paths;
  }

  private collectChainIds(anchorId: string): { ancestors: Set<string>; descendants: Set<string> } {
    const ancestors = new Set<string>();
    const descendants = new Set<string>();
    if (!anchorId) return { ancestors, descendants };
    const { map } = ensureLearningIndex();

    const walkUp = (id: string, depth: number) => {
      if (depth > 4) return;
      const rec = map.get(id);
      if (!rec) return;
      rec.prereqIds.forEach((pid) => {
        if (!ancestors.has(pid)) {
          ancestors.add(pid);
          walkUp(pid, depth + 1);
        }
      });
    };

    const walkDown = (id: string, depth: number) => {
      if (depth > 4) return;
      const rec = map.get(id);
      if (!rec) return;
      rec.unlockIds.forEach((uid) => {
        if (!descendants.has(uid)) {
          descendants.add(uid);
          walkDown(uid, depth + 1);
        }
      });
    };

    walkUp(anchorId, 0);
    walkDown(anchorId, 0);
    return { ancestors, descendants };
  }

  private updateSelectionVisuals(): void {
    const focusId = this.hoveredLessonId || this.selectedLessonId;
    const { ancestors, descendants } = this.collectChainIds(focusId);
    const hasFocus = Boolean(focusId && this.placedMap.has(focusId));

    this.nodesLayerEl.querySelectorAll<HTMLElement>('.mm-lmap-node').forEach((el) => {
      const id = el.dataset.lessonId || '';
      const isSelected = id === this.selectedLessonId;
      const isAnc = ancestors.has(id);
      const isDesc = descendants.has(id);
      const isFocus = id === focusId;
      el.classList.toggle('is-selected', isSelected);
      el.classList.toggle('is-prereq', isAnc);
      el.classList.toggle('is-unlock', isDesc);
      el.classList.toggle('is-dimmed', hasFocus && !isFocus && !isAnc && !isDesc);
    });

    this.svgEl.querySelectorAll<SVGPathElement>('.mm-lmap-edge').forEach((path) => {
      const from = path.dataset.from || '';
      const to = path.dataset.to || '';
      const isPrereqEdge =
        hasFocus && (to === focusId || (ancestors.has(to) && (ancestors.has(from) || from === focusId)));
      const isUnlockEdge =
        hasFocus && (from === focusId || (descendants.has(from) && (descendants.has(to) || to === focusId)));

      path.classList.toggle('is-prereq-edge', isPrereqEdge);
      path.classList.toggle('is-unlock-edge', isUnlockEdge);
      path.classList.toggle('is-dimmed-edge', hasFocus && !isPrereqEdge && !isUnlockEdge);
      path.setAttribute(
        'marker-end',
        isPrereqEdge
          ? 'url(#mm-arrow-prereq)'
          : isUnlockEdge
            ? 'url(#mm-arrow-unlock)'
            : 'url(#mm-arrow-base)'
      );
    });
  }
}
