/**
 * Interactive 3D Formula Knowledge Graph for Master Math Studio.
 * Organizes all 161 lessons & 1,256 formulas into a 3D orbital constellation
 * by semantic hubs (Diện tích, Chu vi, Thể tích, Hằng đẳng thức, Lượng giác, ...)
 * with live search highlighting, category filtering, and Raycaster 3D node picking.
 * Strictly zero emojis.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  MASTER_MATH_LESSONS,
  getLessonFormulaCount,
  getLessonFormulaSheet,
  type MathLessonItem,
} from './masterMathCurriculum';
import type { SandboxTheme } from './masterMathSandbox';

export interface GraphCategoryDef {
  id: string;
  label: string;
  colorHex: number;
  cssColor: string;
}

export const GRAPH_CATEGORIES: GraphCategoryDef[] = [
  { id: 'area', label: 'Diện tích', colorHex: 0x2563eb, cssColor: '#2563eb' },
  { id: 'perimeter', label: 'Chu vi', colorHex: 0x0ea5e9, cssColor: '#0ea5e9' },
  { id: 'volume', label: 'Thể tích & 3D', colorHex: 0x059669, cssColor: '#059669' },
  { id: 'identities', label: 'Hằng đẳng thức', colorHex: 0xd97706, cssColor: '#d97706' },
  { id: 'trig', label: 'Lượng giác', colorHex: 0x9333ea, cssColor: '#9333ea' },
  { id: 'calculus', label: 'Đạo hàm & Tích phân', colorHex: 0xe11d48, cssColor: '#e11d48' },
  { id: 'triangle', label: 'Hình Tam giác', colorHex: 0x16a34a, cssColor: '#16a34a' },
  { id: 'circle', label: 'Góc & Đường tròn', colorHex: 0x0284c7, cssColor: '#0284c7' },
  { id: 'equations', label: 'PT & Đại số', colorHex: 0x4f46e5, cssColor: '#4f46e5' },
  { id: 'inequalities', label: 'Bất đẳng thức', colorHex: 0xea580c, cssColor: '#ea580c' },
  { id: 'number_theory', label: 'Số học', colorHex: 0x0d9488, cssColor: '#0d9488' },
  { id: 'combinatorics', label: 'Tổ hợp & Xác suất', colorHex: 0xc026d3, cssColor: '#c026d3' },
  { id: 'stem_ai', label: 'STEM & AI', colorHex: 0x06b6d4, cssColor: '#06b6d4' },
];

export interface GraphSearchMatch {
  lesson: MathLessonItem;
  categoryId: string;
  categoryLabel: string;
  categoryColor: string;
  formulaCount: number;
  matchedFormulaName?: string;
}

interface LessonNodeMeta {
  lesson: MathLessonItem;
  primaryCat: string;
  allCats: Set<string>;
  searchHay: string;
  sheetEntries: Array<{ name: string; tex: string; note?: string }>;
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  baseColor: number;
}

interface HubNodeMeta {
  cat: GraphCategoryDef;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  label: THREE.Sprite;
}

export function classifyLessonCategories(lesson: MathLessonItem): { primary: string; all: Set<string> } {
  const sheet = getLessonFormulaSheet(lesson);
  const fullText = `${lesson.id} ${lesson.title} ${lesson.branchSubLabel} ${lesson.formulaTeX} ${sheet
    .map((e) => `${e.name} ${e.tex}`)
    .join(' ')}`.toLowerCase();
  const titleLow = `${lesson.id} ${lesson.title}`.toLowerCase();

  const all = new Set<string>();

  if (
    titleLow.includes('stem-') ||
    titleLow.includes('linear-prog') ||
    titleLow.includes('statistics') ||
    titleLow.includes('hyperbolic-series') ||
    fullText.includes('gradient') ||
    fullText.includes('entropy') ||
    fullText.includes('trị riêng') ||
    fullText.includes('fourier') ||
    fullText.includes('svd')
  ) {
    all.add('stem_ai');
  }
  if (
    fullText.includes('diện tích') ||
    titleLow.includes('area') ||
    titleLow.includes('rect') ||
    titleLow.includes('heron') ||
    titleLow.includes('rhombus') ||
    titleLow.includes('trapezoid') ||
    titleLow.includes('parallelogram') ||
    titleLow.includes('quadrilaterals') ||
    titleLow.includes('hexagon') ||
    titleLow.includes('circle') ||
    titleLow.includes('ellipse') ||
    titleLow.includes('box-3d') ||
    titleLow.includes('cone-cyl') ||
    titleLow.includes('solids-complete') ||
    titleLow.includes('sphere-cavalieri')
  ) {
    all.add('area');
  }
  if (
    fullText.includes('chu vi') ||
    fullText.includes('độ dài cung') ||
    titleLow.includes('rect') ||
    titleLow.includes('polyline') ||
    titleLow.includes('hexagon') ||
    titleLow.includes('parallelogram') ||
    titleLow.includes('rhombus') ||
    titleLow.includes('trapezoid') ||
    titleLow.includes('quadrilaterals') ||
    titleLow.includes('triangle-area') ||
    titleLow.includes('circle-complete') ||
    titleLow.includes('g5-geo-circle') ||
    titleLow.includes('ellipse') ||
    titleLow.includes('area-volume-arc') ||
    titleLow.includes('box-3d') ||
    titleLow.includes('thales')
  ) {
    all.add('perimeter');
  }
  if (
    fullText.includes('thể tích') ||
    fullText.includes('hình chóp') ||
    fullText.includes('hình nón') ||
    fullText.includes('hình trụ') ||
    fullText.includes('hình cầu') ||
    fullText.includes('lăng trụ') ||
    fullText.includes('mặt cầu') ||
    fullText.includes('oxyz') ||
    titleLow.includes('solid') ||
    titleLow.includes('box-3d') ||
    titleLow.includes('pyramid') ||
    titleLow.includes('prism') ||
    titleLow.includes('unit-area-vol') ||
    titleLow.includes('cone-cyl') ||
    titleLow.includes('sphere') ||
    titleLow.includes('simson-ratio') ||
    titleLow.includes('euler-poly') ||
    titleLow.includes('skew-lines') ||
    titleLow.includes('point-plane') ||
    titleLow.includes('revolution') ||
    titleLow.includes('area-volume-arc') ||
    titleLow.includes('space-')
  ) {
    all.add('volume');
  }
  if (
    fullText.includes('hằng đẳng thức') ||
    titleLow.includes('-id') ||
    titleLow.includes('diff-sq') ||
    titleLow.includes('sq-diff') ||
    titleLow.includes('cubes') ||
    titleLow.includes('binomial') ||
    titleLow.includes('factoring')
  ) {
    all.add('identities');
  }
  if (fullText.includes('lượng giác') || titleLow.includes('trig') || fullText.includes('\\sin') || fullText.includes('\\cos')) {
    all.add('trig');
  }
  if (
    fullText.includes('đạo hàm') ||
    fullText.includes('tích phân') ||
    fullText.includes('nguyên hàm') ||
    fullText.includes('vi phân') ||
    fullText.includes('giới hạn') ||
    titleLow.includes('calc') ||
    titleLow.includes('derivative') ||
    titleLow.includes('integral') ||
    titleLow.includes('revolution') ||
    titleLow.includes('diff-eq') ||
    titleLow.includes('squeeze')
  ) {
    all.add('calculus');
  }
  if (
    fullText.includes('tam giác') ||
    titleLow.includes('tri') ||
    titleLow.includes('pythagoras') ||
    titleLow.includes('thales') ||
    titleLow.includes('ceva') ||
    titleLow.includes('menelaus') ||
    titleLow.includes('stewart') ||
    titleLow.includes('euler-line') ||
    titleLow.includes('heron')
  ) {
    all.add('triangle');
  }
  if (
    fullText.includes('đường tròn') ||
    fullText.includes('hình tròn') ||
    fullText.includes('góc nội tiếp') ||
    fullText.includes('phương tích') ||
    fullText.includes('ptolemy') ||
    fullText.includes('elip') ||
    fullText.includes('nghịch đảo') ||
    titleLow.includes('circle') ||
    titleLow.includes('inscribed') ||
    titleLow.includes('tangent-chord') ||
    titleLow.includes('harmonic') ||
    titleLow.includes('simson-miquel') ||
    titleLow.includes('inversion') ||
    titleLow.includes('radical-axis') ||
    titleLow.includes('mixtilinear') ||
    titleLow.includes('symmedian')
  ) {
    all.add('circle');
  }
  if (
    fullText.includes('bất đẳng thức') ||
    fullText.includes('am-gm') ||
    fullText.includes('cauchy-schwarz') ||
    fullText.includes('hölder') ||
    fullText.includes('schur') ||
    fullText.includes('jensen') ||
    titleLow.includes('ineq') ||
    titleLow.includes('engel') ||
    titleLow.includes('abel')
  ) {
    all.add('inequalities');
  }
  if (
    fullText.includes('đồng dư') ||
    fullText.includes('nguyên tố') ||
    fullText.includes('fermat') ||
    fullText.includes('euler') && lesson.branch === 'algebra' ||
    fullText.includes('ưcln') ||
    titleLow.includes('imo-nt') ||
    titleLow.includes('euclid-gcd') ||
    titleLow.includes('crt') ||
    titleLow.includes('wilson') ||
    titleLow.includes('prime') ||
    titleLow.includes('div-rem') ||
    titleLow.includes('powers')
  ) {
    all.add('number_theory');
  }
  if (
    fullText.includes('xác suất') ||
    fullText.includes('tổ hợp') ||
    fullText.includes('catalan') ||
    fullText.includes('dirichlet') ||
    fullText.includes('ramsey') ||
    fullText.includes('bayes') ||
    fullText.includes('tứ phân vị') ||
    fullText.includes('markov') ||
    titleLow.includes('comb') ||
    titleLow.includes('prob') ||
    titleLow.includes('grouped-stats') ||
    titleLow.includes('venn') ||
    titleLow.includes('stars-bars') ||
    titleLow.includes('normal-dist')
  ) {
    all.add('combinatorics');
  }
  if (
    all.size === 0 ||
    fullText.includes('phương trình') ||
    fullText.includes('hàm số') ||
    fullText.includes('ma trận') ||
    titleLow.includes('alg-')
  ) {
    all.add('equations');
  }

  // Pick crisp primary hub by priority
  let primary = 'equations';
  if (titleLow.includes('stem-') || titleLow.includes('linear-prog') || titleLow.includes('hyperbolic-series') || titleLow.includes('statistics')) primary = 'stem_ai';
  else if (titleLow.includes('trig')) primary = 'trig';
  else if (titleLow.includes('calc') || titleLow.includes('integral') || titleLow.includes('derivative') || titleLow.includes('differential') || titleLow.includes('revolution') || titleLow.includes('diff-eq') || titleLow.includes('squeeze')) primary = 'calculus';
  else if (titleLow.includes('solid') || titleLow.includes('box-3d') || titleLow.includes('pyramid') || titleLow.includes('prism') || titleLow.includes('space-') || titleLow.includes('unit-area-vol') || titleLow.includes('cone-cyl') || titleLow.includes('oxyz') || titleLow.includes('sphere') || titleLow.includes('point-plane') || titleLow.includes('skew-lines') || titleLow.includes('simson-ratio') || titleLow.includes('euler-poly')) primary = 'volume';
  else if (titleLow.includes('-id') || titleLow.includes('diff-sq') || titleLow.includes('sq-diff') || titleLow.includes('cubes') || titleLow.includes('factoring')) primary = 'identities';
  else if (titleLow.includes('ineq') || titleLow.includes('amgm') || titleLow.includes('cauchy-schwarz') || titleLow.includes('engel') || titleLow.includes('schur') || titleLow.includes('jensen') || titleLow.includes('holder') || titleLow.includes('abel')) primary = 'inequalities';
  else if (titleLow.includes('imo-nt') || titleLow.includes('nt-') || titleLow.includes('fermat') || titleLow.includes('euclid-gcd') || titleLow.includes('euler-totient') || titleLow.includes('crt') || titleLow.includes('wilson') || titleLow.includes('prime')) primary = 'number_theory';
  else if (titleLow.includes('imo-comb') || titleLow.includes('comb') || titleLow.includes('prob') || titleLow.includes('grouped-stats') || titleLow.includes('bayes') || titleLow.includes('catalan') || titleLow.includes('dirichlet') || titleLow.includes('stars-bars') || titleLow.includes('normal-dist') || titleLow.includes('venn')) primary = 'combinatorics';
  else if (titleLow.includes('rect') || titleLow.includes('polyline') || titleLow.includes('hexagon')) primary = 'perimeter';
  else if (titleLow.includes('area') || titleLow.includes('rhombus') || titleLow.includes('trapezoid') || titleLow.includes('parallelogram')) primary = 'area';
  else if (titleLow.includes('circle') || titleLow.includes('cyclic') || titleLow.includes('inscribed') || titleLow.includes('tangent-chord') || titleLow.includes('power-point') || titleLow.includes('ptolemy') || titleLow.includes('ellipse') || titleLow.includes('conic') || titleLow.includes('inversion') || titleLow.includes('harmonic') || titleLow.includes('radical-axis') || titleLow.includes('simson-miquel') || titleLow.includes('mixtilinear') || titleLow.includes('nine-point') || titleLow.includes('symmedian')) primary = 'circle';
  else if (titleLow.includes('tri') || titleLow.includes('symmetry') || titleLow.includes('vectors-basics') || titleLow.includes('pythagoras') || titleLow.includes('thales') || titleLow.includes('ceva') || titleLow.includes('menelaus') || titleLow.includes('stewart') || titleLow.includes('euler-line') || titleLow.includes('heron') || titleLow.includes('quad')) primary = 'triangle';
  else if (all.has('area')) primary = 'area';
  else if (all.has('perimeter')) primary = 'perimeter';

  all.add(primary);
  return { primary, all };
}

export class MasterMathGraph3D {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private rootGroup: THREE.Group;
  private edgeGroup: THREE.Group;

  private hubs: HubNodeMeta[] = [];
  private nodes: LessonNodeMeta[] = [];
  private coreMesh: THREE.Mesh;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(-99, -99);
  private hoveredLesson: LessonNodeMeta | null = null;
  private hoveredHub: HubNodeMeta | null = null;
  private isPointerDown = false;
  private pointerDownPos = { x: 0, y: 0 };

  private activeCategory = 'all';
  private activeQuery = '';
  private completedIds = new Set<string>();
  private selectedLessonId = '';
  private rafId: number | null = null;
  private visible = false;
  private autoSpin = true;

  private onSelectLesson?: (lesson: MathLessonItem, openImmediately?: boolean) => void;
  private onSelectCategory?: (catId: string) => void;
  private onHoverChange?: (info: { title: string; subtitle: string; x: number; y: number } | null) => void;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: {
      onSelectLesson?: (lesson: MathLessonItem, openImmediately?: boolean) => void;
      onSelectCategory?: (catId: string) => void;
      onHoverChange?: (info: { title: string; subtitle: string; x: number; y: number } | null) => void;
    }
  ) {
    this.canvas = canvas;
    this.onSelectLesson = callbacks.onSelectLesson;
    this.onSelectCategory = callbacks.onSelectCategory;
    this.onHoverChange = callbacks.onHoverChange;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x090f1e, 0.014);
    this.camera = new THREE.PerspectiveCamera(44, 1.4, 0.1, 200);
    this.camera.position.set(0, 13, 30);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 9;
    this.controls.maxDistance = 56;

    const amb = new THREE.AmbientLight(0xdbeafe, 0.9);
    this.scene.add(amb);
    const dir = new THREE.DirectionalLight(0xffffff, 0.95);
    dir.position.set(16, 24, 18);
    this.scene.add(dir);
    const rim = new THREE.PointLight(0x6366f1, 1.4, 48);
    rim.position.set(-14, -8, -14);
    this.scene.add(rim);

    this.rootGroup = new THREE.Group();
    this.edgeGroup = new THREE.Group();
    this.rootGroup.add(this.edgeGroup);
    this.scene.add(this.rootGroup);

    // Subtle cosmic micro-starfield for crisp 3D depth perception
    const starPositions = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) {
      const r = 24 + (i % 19) * 1.4;
      const th = i * 2.39996;
      const ph = Math.acos(1 - (2 * (i + 0.5)) / 220);
      starPositions[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPositions[i * 3 + 1] = r * Math.cos(ph);
      starPositions[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.scene.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.14, transparent: true, opacity: 0.45 })
      )
    );

    // Core glowing center node with wireframe geodesic halo
    this.coreMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.82, 28, 28),
      new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x2563eb,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.35,
      })
    );
    this.rootGroup.add(this.coreMesh);
    const coreHalo = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.22, 1),
      new THREE.MeshBasicMaterial({ color: 0x60a5fa, wireframe: true, transparent: true, opacity: 0.28 })
    );
    this.rootGroup.add(coreHalo);
    this.rootGroup.add(this.makeGlowSprite('#3b82f6', new THREE.Vector3(0, 0, 0), 4.2));
    this.rootGroup.add(this.makeSpriteLabel('MASTER MATH 3D', new THREE.Vector3(0, 1.65, 0), '#60a5fa', 0.92));

    this.buildGraphGeometry();
    this.setTheme('light');
    this.bindPointerEvents();
    this.resize();
  }

  private makeGlowSprite(colorHex: string, pos: THREE.Vector3, size: number): THREE.Sprite {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0, colorHex);
      grad.addColorStop(0.35, `${colorHex}66`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const spr = new THREE.Sprite(mat);
    spr.position.copy(pos);
    spr.scale.set(size, size, 1);
    return spr;
  }

  private makeSpriteLabel(text: string, pos: THREE.Vector3, colorHex: string, scaleMul = 1): THREE.Sprite {
    const c = document.createElement('canvas');
    c.width = 360;
    c.height = 68;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
      ctx.strokeStyle = `${colorHex}cc`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(14, 12, c.width - 28, c.height - 24, 22);
      ctx.fill();
      ctx.stroke();

      // Tiny glowing status dot inside pill
      ctx.fillStyle = colorHex;
      ctx.beginPath();
      ctx.arc(36, c.height / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '700 22px "Inter", "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, c.width / 2 + 6, c.height / 2 + 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const spr = new THREE.Sprite(mat);
    spr.position.copy(pos);
    spr.scale.set(3.45 * scaleMul, 0.65 * scaleMul, 1);
    return spr;
  }

  private buildGraphGeometry(): void {
    const hubRadius = 10.2;
    const hubMap = new Map<string, HubNodeMeta>();
    const coreEdgePts: THREE.Vector3[] = [];

    // 1. Place 12 category hubs in a spacious 3D constellation
    GRAPH_CATEGORIES.forEach((cat, idx) => {
      const angle = (idx / GRAPH_CATEGORIES.length) * Math.PI * 2;
      const yOff = idx % 2 === 0 ? 2.6 : -2.6;
      const pos = new THREE.Vector3(Math.cos(angle) * hubRadius, yOff, Math.sin(angle) * hubRadius);

      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.48, 22, 22),
        new THREE.MeshStandardMaterial({
          color: cat.colorHex,
          emissive: cat.colorHex,
          emissiveIntensity: 0.55,
          roughness: 0.22,
          metalness: 0.25,
        })
      );
      mesh.position.copy(pos);
      mesh.userData = { kind: 'hub', catId: cat.id };
      this.rootGroup.add(mesh);
      this.rootGroup.add(this.makeGlowSprite(cat.cssColor, pos, 2.5));

      const label = this.makeSpriteLabel(cat.label, pos.clone().add(new THREE.Vector3(0, 1.02, 0)), cat.cssColor, 0.84);
      this.rootGroup.add(label);

      coreEdgePts.push(new THREE.Vector3(0, 0, 0), pos.clone());
      const meta: HubNodeMeta = { cat, mesh, pos, label };
      this.hubs.push(meta);
      hubMap.set(cat.id, meta);
    });

    // Draw subtle luminous core-to-hub spoke lines
    const coreLineGeo = new THREE.BufferGeometry().setFromPoints(coreEdgePts);
    this.edgeGroup.add(
      new THREE.LineSegments(
        coreLineGeo,
        new THREE.LineBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.26 })
      )
    );

    // 2. Group all 161 lessons by primary hub and arrange in crisp 3D Fibonacci spheres around each hub
    const byHub = new Map<string, Array<{ lesson: MathLessonItem; allCats: Set<string> }>>();
    for (const lesson of MASTER_MATH_LESSONS) {
      const cls = classifyLessonCategories(lesson);
      if (!byHub.has(cls.primary)) byHub.set(cls.primary, []);
      byHub.get(cls.primary)!.push({ lesson, allCats: cls.all });
    }

    const lessonEdgePts: THREE.Vector3[] = [];
    const lessonGeo = new THREE.SphereGeometry(0.19, 14, 14);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    byHub.forEach((items, catId) => {
      const hub = hubMap.get(catId);
      if (!hub) return;
      const n = items.length;
      const orbitR = Math.min(4.4, 2.2 + Math.sqrt(n) * 0.42);
      const radialOut = hub.pos.clone().normalize();

      items.forEach(({ lesson, allCats }, idx) => {
        const y = 1 - (idx / Math.max(1, n - 1)) * 2;
        const radAtY = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * idx;
        const localOff = new THREE.Vector3(
          Math.cos(theta) * radAtY * orbitR,
          y * orbitR * 0.8,
          Math.sin(theta) * radAtY * orbitR
        );
        const pos = hub.pos.clone().add(radialOut.clone().multiplyScalar(2.3)).add(localOff);

        const mat = new THREE.MeshStandardMaterial({
          color: hub.cat.colorHex,
          emissive: hub.cat.colorHex,
          emissiveIntensity: 0.32,
          roughness: 0.25,
          metalness: 0.15,
          transparent: true,
          opacity: 0.92,
        });
        const mesh = new THREE.Mesh(lessonGeo, mat);
        mesh.position.copy(pos);
        mesh.userData = { kind: 'lesson', lessonId: lesson.id };
        this.rootGroup.add(mesh);

        lessonEdgePts.push(hub.pos.clone(), pos.clone());

        const sheetEntries = getLessonFormulaSheet(lesson);
        const searchHay = `${lesson.title} lop ${lesson.grade} ${lesson.branchSubLabel} ${lesson.formulaTeX} ${sheetEntries
          .map((e) => `${e.name} ${e.tex} ${e.note || ''}`)
          .join(' ')}`.toLowerCase();

        this.nodes.push({
          lesson,
          primaryCat: catId,
          allCats,
          searchHay,
          sheetEntries,
          mesh,
          basePos: pos,
          baseColor: hub.cat.colorHex,
        });
      });
    });

    const lessonLineGeo = new THREE.BufferGeometry().setFromPoints(lessonEdgePts);
    this.edgeGroup.add(
      new THREE.LineSegments(
        lessonLineGeo,
        new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.2 })
      )
    );
  }

  private bindPointerEvents(): void {
    const updatePointer = (ev: MouseEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    this.canvas.addEventListener('pointerdown', (ev) => {
      this.isPointerDown = true;
      this.autoSpin = false;
      this.pointerDownPos = { x: ev.clientX, y: ev.clientY };
      updatePointer(ev);
    });

    this.canvas.addEventListener('pointermove', (ev) => {
      updatePointer(ev);
      if (this.isPointerDown) return;
      this.performRaycast(ev.clientX, ev.clientY);
    });

    this.canvas.addEventListener('pointerup', (ev) => {
      const dist = Math.hypot(ev.clientX - this.pointerDownPos.x, ev.clientY - this.pointerDownPos.y);
      this.isPointerDown = false;
      if (dist < 6) {
        updatePointer(ev);
        this.performRaycast(ev.clientX, ev.clientY);
        if (this.hoveredLesson) {
          this.onSelectLesson?.(this.hoveredLesson.lesson, false);
        } else if (this.hoveredHub) {
          this.onSelectCategory?.(this.hoveredHub.cat.id);
        }
      }
    });

    this.canvas.addEventListener('dblclick', (ev) => {
      updatePointer(ev);
      this.performRaycast(ev.clientX, ev.clientY);
      if (this.hoveredLesson) {
        this.onSelectLesson?.(this.hoveredLesson.lesson, true);
      }
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.hoveredLesson = null;
      this.hoveredHub = null;
      this.canvas.style.cursor = 'grab';
      this.onHoverChange?.(null);
    });
  }

  private performRaycast(clientX: number, clientY: number): void {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets: THREE.Object3D[] = [
      ...this.nodes.map((n) => n.mesh),
      ...this.hubs.map((h) => h.mesh),
    ];
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) {
      this.hoveredLesson = null;
      this.hoveredHub = null;
      this.canvas.style.cursor = 'grab';
      this.onHoverChange?.(null);
      return;
    }

    const hitObj = hits[0].object;
    const rect = this.canvas.getBoundingClientRect();
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;

    if (hitObj.userData?.kind === 'lesson') {
      const found = this.nodes.find((n) => n.lesson.id === hitObj.userData.lessonId) || null;
      this.hoveredLesson = found;
      this.hoveredHub = null;
      if (found) {
        const doneTag = this.completedIds.has(found.lesson.id) ? 'Đã hoàn thành' : 'Chưa học';
        this.canvas.style.cursor = 'pointer';
        this.onHoverChange?.({
          title: `[Lớp ${found.lesson.grade}] ${found.lesson.title}`,
          subtitle: `${getLessonFormulaCount(found.lesson)} CT • ${doneTag} • Bấm để xem chi tiết, nháy đúp để mở`,
          x: relX,
          y: relY,
        });
      }
      return;
    }

    if (hitObj.userData?.kind === 'hub') {
      const foundHub = this.hubs.find((h) => h.cat.id === hitObj.userData.catId) || null;
      this.hoveredHub = foundHub;
      this.hoveredLesson = null;
      if (foundHub) {
        const cnt = this.nodes.filter((n) => n.allCats.has(foundHub.cat.id)).length;
        this.canvas.style.cursor = 'pointer';
        this.onHoverChange?.({
          title: `Cụm: ${foundHub.cat.label}`,
          subtitle: `${cnt} chuyên đề liên quan • Bấm để lọc cụm này`,
          x: relX,
          y: relY,
        });
      }
    }
  }

  public setProgressState(completedIds: Set<string>, selectedLessonId?: string): void {
    this.completedIds = new Set(completedIds);
    if (selectedLessonId !== undefined) this.selectedLessonId = selectedLessonId;
    this.setFilter(this.activeCategory, this.activeQuery);
  }

  public focusLesson(lessonId: string): void {
    this.selectedLessonId = lessonId;
    const node = this.nodes.find((n) => n.lesson.id === lessonId);
    if (!node) return;
    this.autoSpin = false;
    this.controls.target.copy(node.basePos);
    const outDir = node.basePos.clone().normalize();
    this.camera.position.copy(
      node.basePos.clone().add(outDir.multiplyScalar(7.5)).add(new THREE.Vector3(0, 2.5, 0))
    );
    this.controls.update();
    this.setFilter(this.activeCategory, this.activeQuery);
  }

  public setFilter(categoryId: string, query: string): GraphSearchMatch[] {
    this.activeCategory = categoryId || 'all';
    this.activeQuery = query.trim().toLowerCase();
    const tokens = this.activeQuery.split(/\s+/).filter(Boolean);
    const hasFilter = this.activeCategory !== 'all' || tokens.length > 0;

    const matches: GraphSearchMatch[] = [];
    const catLookup = new Map(GRAPH_CATEGORIES.map((c) => [c.id, c]));

    for (const node of this.nodes) {
      const catOk = this.activeCategory === 'all' || node.allCats.has(this.activeCategory);
      const qOk = tokens.length === 0 || tokens.every((tk) => node.searchHay.includes(tk));
      const matched = catOk && qOk;
      const isDone = this.completedIds.has(node.lesson.id);
      const isSelected = this.selectedLessonId === node.lesson.id;

      const mat = node.mesh.material as THREE.MeshStandardMaterial;
      if (matched) {
        const isHighlighted = hasFilter;
        const colorHex = isSelected
          ? 0x38bdf8
          : isDone
            ? 0x10b981
            : isHighlighted
              ? 0xfbbf24
              : node.baseColor;
        mat.color.setHex(colorHex);
        mat.emissive.setHex(colorHex);
        mat.emissiveIntensity = isSelected ? 1.15 : isDone ? 0.68 : isHighlighted ? 0.82 : 0.32;
        mat.opacity = 1;
        node.mesh.scale.setScalar(isSelected ? 1.75 : isHighlighted ? 1.3 : isDone ? 1.18 : 1.0);

        const matchedSub =
          tokens.length > 0
            ? node.sheetEntries.find((e) => {
                const eh = `${e.name} ${e.tex}`.toLowerCase();
                return tokens.every((tk) => eh.includes(tk));
              })
            : undefined;
        const catInfo = catLookup.get(node.primaryCat) || GRAPH_CATEGORIES[0];
        matches.push({
          lesson: node.lesson,
          categoryId: catInfo.id,
          categoryLabel: catInfo.label,
          categoryColor: catInfo.cssColor,
          formulaCount: getLessonFormulaCount(node.lesson),
          matchedFormulaName: matchedSub?.name,
        });
      } else {
        mat.color.setHex(0x334155);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        mat.opacity = 0.14;
        node.mesh.scale.setScalar(0.65);
      }
    }

    // Highlight matching hubs
    for (const hub of this.hubs) {
      const mat = hub.mesh.material as THREE.MeshStandardMaterial;
      const isSelected = this.activeCategory === hub.cat.id;
      mat.emissiveIntensity = isSelected ? 0.65 : 0.22;
      hub.mesh.scale.setScalar(isSelected ? 1.28 : 1.0);
    }

    // Focus camera gently toward selected category hub
    if (this.activeCategory !== 'all') {
      const hub = this.hubs.find((h) => h.cat.id === this.activeCategory);
      if (hub) {
        this.autoSpin = false;
        this.controls.target.copy(hub.pos);
        const outDir = hub.pos.clone().normalize();
        this.camera.position.copy(hub.pos.clone().add(outDir.multiplyScalar(13)).add(new THREE.Vector3(0, 5, 0)));
        this.controls.update();
      }
    }

    return matches.sort((a, b) => a.lesson.grade - b.lesson.grade);
  }

  public resetCamera(): void {
    this.autoSpin = true;
    this.controls.target.set(0, 0, 0);
    this.camera.position.set(0, 14, 29);
    this.controls.update();
  }

  public setTheme(theme: SandboxTheme): void {
    const bgHex = theme === 'dark' ? 0x060a14 : 0x0b1224;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, 0.014);
  }

  public resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect?.width || 640));
    const h = Math.max(260, Math.floor(rect?.height || 440));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  public setVisible(show: boolean): void {
    this.visible = show;
    if (show) {
      this.resize();
      if (this.rafId === null) {
        const loop = () => {
          if (!this.visible) {
            this.rafId = null;
            return;
          }
          if (this.autoSpin) {
            this.rootGroup.rotation.y += 0.0022;
          }
          this.controls.update();
          this.renderer.render(this.scene, this.camera);
          this.rafId = requestAnimationFrame(loop);
        };
        this.rafId = requestAnimationFrame(loop);
      }
    } else if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
