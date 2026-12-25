import { drawConstruction } from './mathCurriculum/construction3d';
import { PointLabels } from './mathCurriculum/pointLabels';
/**
 * Master Math Interactive Three.js 3D Sandbox & Proof Morph Engine (Grades 1 - 12 + IMO).
 * Renders real 3D tactile objects AND step-by-step visual mathematical proofs:
 * - Archimedes Circle Area N-Wedge Pie-to-Rectangle Unfold + Circumference Unroll
 * - All 7 Algebraic Identities (including a²-b² L-strip rotation & a³-b³ 3-slab decomposition)
 * - Pythagoras 3-Mode Proof (Outward Squares, Frame c², Corner Slide exposing a² & b²)
 * - 180° Triangle Corner Tear, Triangle & Trapezoid 180° Double-Flip, Rhombus 4-Triangle Fold
 * - Cube-into-3-Congruent-Pyramids Volume Proof (V = 1/3 S·h)
 * - Squeeze Theorem 3-Area Collapse, Secant-to-Tangent Limit, Riemann Convergence, Oxyz & IMO 3D
 * Strictly zero emojis and zero circular imports.
 */

import * as THREE from 'three';
import { drawBars } from './mathCurriculum/discreteModels';
import { drawObject } from './mathCurriculum/foundationObjects';
import { drawPlot } from './mathCurriculum/functionPlot';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { MathCameraPreset, MathLessonItem } from './mathCurriculum/types';

export interface SandboxSpecialState {
  kind: 'equality' | 'tangent' | 'optimal' | 'eigen' | 'complete';
  badge: string;
  message: string;
}

export interface SandboxRenderResult {
  headline: string;
  detail: string;
  dimensionMode?: '2d' | '3d';
  recommendedCamera?: MathCameraPreset;
  specialState?: SandboxSpecialState;
}

export interface SandboxDimensionSpec {
  is2D: boolean;
  plane: 'xy' | 'xz' | '3d';
  recommendedCamera: MathCameraPreset;
  badgeText: string;
}

const XY_2D_CIRCLE_VARIANTS = new Set([
  'trig_unit',
  'circle_perimeter_lab',
  'complex_loci_2d',
  'inversion_3d',
  'nine_point_circle_3d',
  'radical_axis_3d',
  'simson_steiner_3d',
  'harmonic_bundle_3d',
]);

const TRUE_3D_FUNCTION_VARIANTS = new Set([
  'solid_revolution',
  'complex_spiral',
  'trig_double_wave',
]);

export function getSandboxDimensionSpec(
  kind: MathLessonItem['sandboxKind'],
  variant: string,
  params?: Record<string, number>
): SandboxDimensionSpec {
  if (/^(surface|path|bars|object|construction):/.test(variant)) return {is2D:false,plane:'3d',recommendedCamera:'3d',badgeText:'3D'};
  if (/^(curve|field|polar):/.test(variant)) return {is2D:true,plane:'xy',recommendedCamera:'front',badgeText:'2D'};
  if (kind === 'blocks_3d' && variant === 'sum_cubes_squares') {
    return { is2D: true, plane: 'xy', recommendedCamera: 'front', badgeText: '2D PHẲNG' };
  }
  if (kind === 'fraction_3d' && variant === 'geometric_series_2d') {
    return { is2D: true, plane: 'xy', recommendedCamera: 'front', badgeText: '2D PHẲNG' };
  }
  if (kind === 'polygon_3d') {
    if (
      variant === 'polyline' ||
      variant === 'rect_perimeter_lab' ||
      variant === 'triangle_variants_lab' ||
      variant === 'pick_lattice_2d'
    ) {
      return { is2D: true, plane: 'xy', recommendedCamera: 'front', badgeText: '2D PHẲNG' };
    }
    return { is2D: true, plane: 'xz', recommendedCamera: 'top', badgeText: '2D PHẲNG' };
  }
  if (kind === 'pythagoras_3d') {
    if (variant === 'box_diag_3d') {
      return { is2D: false, plane: '3d', recommendedCamera: '3d', badgeText: '3D KHÔNG GIAN' };
    }
    if (variant === 'trig_right') {
      return { is2D: true, plane: 'xy', recommendedCamera: 'front', badgeText: '2D PHẲNG' };
    }
    return { is2D: true, plane: 'xz', recommendedCamera: 'top', badgeText: '2D PHẲNG' };
  }
  if (kind === 'circle_3d') {
    if (XY_2D_CIRCLE_VARIANTS.has(variant)) {
      return { is2D: true, plane: 'xy', recommendedCamera: 'front', badgeText: '2D PHẲNG' };
    }
    return { is2D: true, plane: 'xz', recommendedCamera: 'top', badgeText: '2D PHẲNG' };
  }
  if (kind === 'identity_3d') {
    if (
      variant === 'cube_ab' ||
      variant === 'cube_diff_ab' ||
      variant === 'a3_minus_b3' ||
      variant === 'a3_plus_b3' ||
      variant === 'gauss_3cubes'
    ) {
      return { is2D: false, plane: '3d', recommendedCamera: '3d', badgeText: '3D KHÔNG GIAN' };
    }
    return { is2D: true, plane: 'xz', recommendedCamera: 'top', badgeText: '2D PHẲNG' };
  }
  if (kind === 'function_3d') {
    if (TRUE_3D_FUNCTION_VARIANTS.has(variant)) {
      return { is2D: false, plane: '3d', recommendedCamera: '3d', badgeText: '3D KHÔNG GIAN' };
    }
    if (variant === 'formula_lab_3d') {
      const exprId = Math.round(params?.exprId ?? 1);
      if (exprId < 20 || exprId >= 100) {
        return { is2D: false, plane: '3d', recommendedCamera: '3d', badgeText: '3D KHÔNG GIAN' };
      }
      return { is2D: true, plane: 'xy', recommendedCamera: 'front', badgeText: '2D PHẲNG' };
    }
    return { is2D: true, plane: 'xy', recommendedCamera: 'front', badgeText: '2D PHẲNG' };
  }
  if (kind === 'vector_3d') {
    if (variant === 'dot_2d' || variant === 'matrix_det_3d' || variant === 'eigenvector_2d') {
      return { is2D: true, plane: 'xy', recommendedCamera: 'front', badgeText: '2D PHẲNG' };
    }
    return { is2D: false, plane: '3d', recommendedCamera: '3d', badgeText: '3D KHÔNG GIAN' };
  }
  if (kind === 'number_theory_3d') {
    if (variant === 'ramsey_turan_3d' || variant === 'catalan_dyck_3d' || variant === 'pascal_newton') {
      return { is2D: true, plane: 'xy', recommendedCamera: 'front', badgeText: '2D PHẲNG' };
    }
    if (variant === 'modular_clock' || variant === 'euclid_tiles' || variant === 'euclid_gcd') {
      return { is2D: true, plane: 'xz', recommendedCamera: 'top', badgeText: '2D PHẲNG' };
    }
    return { is2D: false, plane: '3d', recommendedCamera: '3d', badgeText: '3D KHÔNG GIAN' };
  }
  if (kind === 'inequality_3d' && variant === 'jensen') {
    return { is2D: true, plane: 'xy', recommendedCamera: 'front', badgeText: '2D PHẲNG' };
  }
  return { is2D: false, plane: '3d', recommendedCamera: '3d', badgeText: '3D KHÔNG GIAN' };
}

export type SandboxTheme = 'light' | 'dark';

function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.round(n * Math.pow(10, digits)) / Math.pow(10, digits);
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

function gcd(x: number, y: number): number {
  let a = Math.abs(Math.round(x));
  let b = Math.abs(Math.round(y));
  while (b !== 0) {
    const t = b;
    b = a % b;
    a = t;
  }
  return a || 1;
}

function disposeGroup(root: THREE.Group): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const anyObj = obj as {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (anyObj.geometry) geos.add(anyObj.geometry);
    if (Array.isArray(anyObj.material)) {
      anyObj.material.forEach((m) => {
        if (m) mats.add(m);
      });
    } else if (anyObj.material) {
      mats.add(anyObj.material);
    }
  });

  mats.forEach((m) => {
    const rec = m as unknown as Record<string, unknown>;
    for (const key of ['map', 'alphaMap', 'emissiveMap']) {
      const tx = rec[key];
      if (tx instanceof THREE.Texture) textures.add(tx);
    }
  });

  textures.forEach((tx) => tx.dispose());
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  root.clear();
}

export class MasterMathSandbox3D {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls | null = null;
  private contentGroup: THREE.Group;
  private gridHelper: THREE.GridHelper | null = null;
  private theme: SandboxTheme = 'light';
  private isVisible = false;
  private autoRotate = false;
  private rafId: number | null = null;
  private needsFrame = false;
  public readonly isWebGlAvailable: boolean;

  private readonly pointLabels: PointLabels;
  constructor(canvas: HTMLCanvasElement) {
    this.pointLabels=new PointLabels(canvas,()=>this.requestRender());
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf0f6ff);

    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, rect.width || 480);
    const h = Math.max(240, rect.height || 340);
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 120);
    this.camera.position.set(8.5, 7.2, 9.5);

    this.contentGroup = new THREE.Group();
    this.scene.add(this.contentGroup);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.15);
    this.scene.add(hemi);
    const dir1 = new THREE.DirectionalLight(0xffffff, 1.05);
    dir1.position.set(8, 14, 10);
    this.scene.add(dir1);
    const dir2 = new THREE.DirectionalLight(0xbae6fd, 0.45);
    dir2.position.set(-8, 6, -9);
    this.scene.add(dir2);

    let ok = false;
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'low-power',
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(w, h, false);
      this.controls = new OrbitControls(this.camera, canvas);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.09;
      this.controls.minDistance = 4;
      this.controls.maxDistance = 30;
      this.controls.target.set(0, 0.8, 0);
      this.controls.addEventListener('change', () => {
        this.requestRender();
      });
      ok = true;
    } catch {
      this.renderer = null;
      this.controls = null;
      ok = false;
    }
    this.isWebGlAvailable = ok;
    this.rebuildGrid();
  }

  private rebuildGrid(): void {
    if (this.gridHelper) {
      this.scene.remove(this.gridHelper);
      this.gridHelper.geometry.dispose();
      const mat = this.gridHelper.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat.dispose();
      this.gridHelper = null;
    }
    const c1 = this.theme === 'light' ? 0x94a3b8 : 0x334155;
    const c2 = this.theme === 'light' ? 0xdbeafe : 0x1e293b;
    this.gridHelper = new THREE.GridHelper(16, 16, c1, c2);
    this.gridHelper.position.y = -0.02;
    this.scene.add(this.gridHelper);
  }

  public setTheme(theme: SandboxTheme): void {
    this.theme = theme;
    this.scene.background = new THREE.Color(theme === 'light' ? 0xf0f6ff : 0x091122);
    this.rebuildGrid();
    this.requestRender();
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    if (this.controls) {
      this.controls.autoRotate = enabled;
      this.controls.autoRotateSpeed = 1.8;
    }
    if (enabled && this.isVisible) {
      this.startLoop();
    } else {
      this.requestRender();
    }
  }

  public setCameraPreset(preset: MathCameraPreset): void {
    if (!this.controls) return;
    if (preset === 'front') {
      this.camera.position.set(0, 0.5, 12.6);
      this.controls.target.set(0, 0.5, 0);
    } else if (preset === 'top') {
      this.camera.position.set(0, 12.8, 0.001);
      this.controls.target.set(0, 0, 0);
    } else {
      this.camera.position.set(8.5, 7.2, 9.5);
      this.controls.target.set(0, 0.9, 0);
    }
    this.controls.update();
    this.requestRender();
  }

  public setVisible(visible: boolean): void {
    this.isVisible = visible;
    if (visible) {
      this.resize();
      this.requestRender();
      if (this.autoRotate) this.startLoop();
    } else if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resize(): void {
    if (!this.renderer) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width || 480));
    const h = Math.max(220, Math.round(rect.height || 340));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.requestRender();
  }

  public requestRender(): void {
    this.needsFrame = true;
    if (this.isVisible && this.rafId === null) {
      this.startLoop();
    }
  }

  private startLoop(): void {
    if (this.rafId !== null || !this.renderer) return;
    let idleTicks = 0;
    const tick = () => {
      if (!this.isVisible || !this.renderer) {
        this.rafId = null;
        return;
      }
      const changed = this.controls ? this.controls.update() : false;
      if (this.needsFrame || changed || this.autoRotate) {
        this.renderer.render(this.scene, this.camera);
        this.pointLabels.paint(this.camera,this.contentGroup,this.theme==='dark');
        this.needsFrame = false;
        idleTicks = 0;
      } else {
        idleTicks++;
      }
      if (!this.autoRotate && idleTicks > 18) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.setVisible(false);
    disposeGroup(this.contentGroup);
    if (this.gridHelper) {
      this.gridHelper.geometry.dispose();
      const mat = this.gridHelper.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat.dispose();
    }
    this.controls?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }

  // ==================== 3D GEOMETRY HELPERS ====================

  private mat(color: number, opacity = 1, metalness = 0.08, roughness = 0.42): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color,
      transparent: opacity < 0.99,
      opacity,
      metalness,
      roughness,
      side: opacity < 0.99 ? THREE.DoubleSide : THREE.FrontSide,
    });
  }

  private makeLabel(
    text: string,
    pos: THREE.Vector3,
    textColor = '#0f172a',
    bgColor = 'rgba(255, 255, 255, 0.92)',
    scaleFactor = 1.0
  ): THREE.Sprite {
    const cvs = document.createElement('canvas');
    const fontPx = 28;
    const ctx = cvs.getContext('2d');
    if (ctx) {
      ctx.font = `700 ${fontPx}px system-ui, -apple-system, sans-serif`;
      const tw = Math.ceil(ctx.measureText(text).width);
      cvs.width = Math.max(64, tw + 26);
      cvs.height = 46;
      ctx.font = `700 ${fontPx}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle =
        this.theme === 'dark' && bgColor === 'rgba(255, 255, 255, 0.92)'
          ? 'rgba(15, 23, 42, 0.9)'
          : bgColor;
      ctx.beginPath();
      ctx.roundRect(2, 2, cvs.width - 4, cvs.height - 4, 12);
      ctx.fill();
      ctx.strokeStyle =
        this.theme === 'dark' ? 'rgba(56, 189, 248, 0.65)' : 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle =
        this.theme === 'dark' && textColor === '#0f172a' ? '#f8fafc' : textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cvs.width * 0.5, cvs.height * 0.5 + 1);
    }
    const tex = new THREE.CanvasTexture(cvs);
    tex.needsUpdate = true;
    const spMat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
    const sp = new THREE.Sprite(spMat);
    sp.userData.caption=text;
    sp.position.copy(pos);
    const aspect = cvs.width / Math.max(1, cvs.height);
    sp.scale.set(0.62 * aspect * scaleFactor, 0.62 * scaleFactor, 1);
    sp.renderOrder = 12;
    this.contentGroup.add(sp);
    return sp;
  }

  private addCylinderRod(
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    radius: number,
    color: number,
    opacity = 1
  ): THREE.Mesh {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(radius, radius, Math.max(0.001, len), 14);
    const mesh = new THREE.Mesh(geo, this.mat(color, opacity));
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    if (len > 1e-5) {
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    }
    this.contentGroup.add(mesh);
    return mesh;
  }

  private addArrow3D(p1: THREE.Vector3, p2: THREE.Vector3, color: number, radius = 0.055): void {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.05) return;
    const headLen = Math.min(0.38, len * 0.3);
    const unit = dir.clone().normalize();
    const shaftEnd = p2.clone().addScaledVector(unit, -headLen);
    this.addCylinderRod(p1, shaftEnd, radius, color);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(radius * 2.5, headLen, 16),
      this.mat(color)
    );
    cone.position.copy(shaftEnd).addScaledVector(unit, headLen * 0.5);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), unit);
    this.contentGroup.add(cone);
  }

  private addPointSphere(pos: THREE.Vector3, radius: number, color: number): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 16), this.mat(color));
    mesh.position.copy(pos);
    this.contentGroup.add(mesh);
    return mesh;
  }

  private addAxes3D(len = 4.6, showZ = true): void {
    const origin = new THREE.Vector3(0, 0, 0);
    this.addArrow3D(new THREE.Vector3(-len, 0, 0), new THREE.Vector3(len, 0, 0), 0xef4444, 0.032);
    this.addArrow3D(new THREE.Vector3(0, -len * 0.75, 0), new THREE.Vector3(0, len, 0), 0x10b981, 0.032);
    this.makeLabel('x', new THREE.Vector3(len + 0.35, 0, 0), '#dc2626', 'rgba(255,255,255,0.88)', 0.85);
    this.makeLabel('y', new THREE.Vector3(0, len + 0.35, 0), '#059669', 'rgba(255,255,255,0.88)', 0.85);
    if (showZ) {
      this.addArrow3D(new THREE.Vector3(0, 0, -len), new THREE.Vector3(0, 0, len), 0x3b82f6, 0.032);
      this.makeLabel('z', new THREE.Vector3(0, 0, len + 0.35), '#2563eb', 'rgba(255,255,255,0.88)', 0.85);
    }
    this.addPointSphere(origin, 0.08, 0x64748b);
  }

  private addTubeCurve(points: THREE.Vector3[], radius: number, color: number, opacity = 1): void {
    if (points.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(points);
    const geo = new THREE.TubeGeometry(curve, Math.max(24, points.length * 2), radius, 10, false);
    const mesh = new THREE.Mesh(geo, this.mat(color, opacity));
    this.contentGroup.add(mesh);
  }

  /**
   * Renders a strictly flat 2D planar polygon (zero 3D extrusion thickness)
   * with a crisp border outline so 2D shapes never look like 3D prisms.
   */
  private addExtrudedShape(
    pts: Array<[number, number]>,
    _depth: number,
    color: number,
    opacity = 0.9,
    rotX = -Math.PI / 2,
    yPos = 0.02
  ): THREE.Mesh {
    const shape = new THREE.Shape();
    pts.forEach(([x, y], idx) => {
      if (idx === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: opacity < 0.99,
      opacity,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = rotX;
    mesh.position.y = Math.max(0.02, yPos);

    // Crisp 2D outline border so edges and vertices are unmistakable
    const borderPts = pts.map(([x, y]) => new THREE.Vector3(x, y, 0.01));
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
    const borderMat = new THREE.LineBasicMaterial({ color: 0x0f172a });
    const borderLine = new THREE.LineLoop(borderGeo, borderMat);
    mesh.add(borderLine);

    this.contentGroup.add(mesh);
    return mesh;
  }

  // ==================== MAIN SCENE ROUTER ====================

  public renderLesson(lesson: MathLessonItem, params: Record<string, number>): SandboxRenderResult {
    disposeGroup(this.contentGroup);
    this.pointLabels.reset();
    const surface=lesson.sandboxVariant?.startsWith('surface:');
    this.contentGroup.scale.setScalar(surface ? .82 : 1);
    this.contentGroup.position.y=surface ? .4 : 0;

    if (!this.isWebGlAvailable) {
      return {
        headline: lesson.title,
        detail: 'Trình duyệt hiện tại không bật WebGL 3D.',
      };
    }

    const dimSpec = getSandboxDimensionSpec(lesson.sandboxKind, lesson.sandboxVariant, params);
    if (this.gridHelper) {
      this.gridHelper.visible = dimSpec.plane !== 'xy';
    }

    let res: SandboxRenderResult = { headline: lesson.title, detail: '' };

    switch (lesson.sandboxKind) {
      case 'blocks_3d':
        res = this.buildBlocks3D(lesson.sandboxVariant, params);
        break;
      case 'fraction_3d':
        res = this.buildFraction3D(lesson.sandboxVariant, params);
        break;
      case 'motion_3d':
        res = this.buildMotion3D(lesson.sandboxVariant, params);
        break;
      case 'polygon_3d':
        res = this.buildPolygon3D(lesson.sandboxVariant, params);
        break;
      case 'identity_3d':
        res = this.buildIdentity3D(lesson.sandboxVariant, params);
        break;
      case 'pythagoras_3d':
        res = this.buildPythagoras3D(lesson.sandboxVariant, params);
        break;
      case 'circle_3d':
        res = this.buildCircle3D(lesson.sandboxVariant, params);
        break;
      case 'function_3d':
        if(lesson.sandboxVariant?.startsWith('construction:')){
          res=drawConstruction(this.contentGroup,lesson.sandboxVariant,params.height??4);
          break;
        }
        if(lesson.sandboxVariant?.startsWith('bars:')){
          res=drawBars(this.contentGroup,lesson.sandboxVariant,params);
          break;
        }
        if(lesson.sandboxVariant?.startsWith('object:')){
          res=drawObject(this.contentGroup,lesson.sandboxVariant,params);
          break;
        }
        res = /^(surface|path|field|curve|polar):/.test(lesson.sandboxVariant)
          ? drawPlot(this.contentGroup,lesson.sandboxVariant,lesson.params,params,this.theme==='dark')
          : this.buildFunction3D(lesson.sandboxVariant, params);
        if (surface) {
          this.makeLabel('x',new THREE.Vector3(3.8,-1.4,3.5),'#1856ac');
          this.makeLabel('y',new THREE.Vector3(-3.85,-1.4,-3.8),'#047857');
          this.makeLabel('F',new THREE.Vector3(-3.5,3.65,3.5),'#963a15');
        }
        break;
      case 'inequality_3d':
        res = this.buildInequality3D(lesson.sandboxVariant, params);
        break;
      case 'number_theory_3d':
        res = this.buildNumberTheory3D(lesson.sandboxVariant, params);
        break;
      case 'vector_3d':
        res = this.buildVector3D(lesson.sandboxVariant, params);
        break;
      case 'solid_3d':
        res = this.buildSolid3D(lesson.sandboxVariant, params);
        break;
      default:
        break;
    }

    this.pointLabels.collect(this.contentGroup);
    res.dimensionMode = dimSpec.is2D ? '2d' : '3d';
    res.recommendedCamera = dimSpec.recommendedCamera;
    if (!res.specialState) {
      res.specialState = this.detectSpecialState(lesson.sandboxKind, lesson.sandboxVariant, params);
    }
    this.requestRender();
    return res;
  }

  private detectSpecialState(
    kind: MathLessonItem['sandboxKind'],
    variant: string,
    p: Record<string, number>
  ): SandboxSpecialState | undefined {
    if (kind === 'inequality_3d') {
      if (variant === 'am_gm' && Math.abs((p.x0 ?? 1) - (p.y0 ?? 4)) < 0.05) {
        return { kind: 'equality', badge: 'ĐẠT DẤU BẰNG', message: 'Hai biến bằng nhau (x = y) ⇒ AM = GM tại đường tiếp xúc!' };
      }
      if (variant === 'am_gm_3var' && Math.abs((p.x ?? 4) - 2) < 0.05 && Math.abs((p.y ?? 2) - 2) < 0.05) {
        return { kind: 'equality', badge: 'ĐẠT CỰC TIỂU', message: 'Hình lập phương cân đối x = y = z = 2 cho tổng cạnh & diện tích nhỏ nhất!' };
      }
      if (variant === 'engel_titu' && Math.abs(2 / (p.x0 ?? 2) - 3 / (p.y0 ?? 3)) < 0.08) {
        return { kind: 'equality', badge: 'ĐẠT DẤU BẰNG', message: 'Tỉ lệ a/x = b/y khớp tuyệt đối ⇒ Mặt cong tiếp xúc nhau!' };
      }
      if (variant === 'schur_3d' && Math.abs((p.x ?? 1.8) - 1) < 0.08 && Math.abs((p.y ?? 1.2) - 1) < 0.08) {
        return { kind: 'equality', badge: 'ĐẠT DẤU BẰNG', message: 'Tại điểm đối xứng a = b = c = 1, hai vế Schur bằng nhau!' };
      }
      if (variant === 'holder_muirhead_3d' && Math.abs((p.a ?? 2) - 1) < 0.08 && Math.abs((p.b ?? 1.2) - 1) < 0.08) {
        return { kind: 'equality', badge: 'ĐẠT DẤU BẰNG', message: 'Điểm tiếp xúc duy nhất a = b = c = 1 ⇒ VT = VP!' };
      }
      if (variant === 'jensen' && Math.abs((p.x1 ?? -2) - (p.x2 ?? 4)) < 0.08) {
        return { kind: 'equality', badge: 'ĐẠT DẤU BẰNG', message: 'x₁ = x₂ ⇒ Dây cung chạm đường cong tại đúng một điểm!' };
      }
    }
    if (kind === 'solid_3d' && variant === 'oxyz_sphere_plane') {
      const r = p.r ?? 2.5;
      const d = p.planeH ?? p.d ?? 1.25;
      if (Math.abs(d - r) < 0.05) {
        return { kind: 'tangent', badge: 'TIẾP XÚC MẶT CẦU', message: 'd(I, (P)) = R ⇒ Mặt phẳng tiếp xúc mặt cầu tại 1 tiếp điểm duy nhất!' };
      }
      if (Math.abs(d) < 0.05) {
        return { kind: 'optimal', badge: 'ĐƯỜNG TRÒN LỚN', message: 'd = 0 ⇒ Mặt phẳng đi qua tâm I tạo giao tuyến bán kính cực đại r = R!' };
      }
    }
    if (kind === 'function_3d' && (variant === 'quadratic' || variant === 'quadratic_sign')) {
      const a = p.a ?? 1;
      const b = p.b ?? 0;
      const c = p.c ?? -1;
      const delta = b * b - 4 * a * c;
      if (Math.abs(delta) < 0.08) {
        return { kind: 'tangent', badge: 'NGHIỆM KÉP (Δ = 0)', message: 'Parabol tiếp xúc trục hoành Ox tại đúng đỉnh I(-b/2a; 0)!' };
      }
    }
    if (kind === 'polygon_3d' && variant === 'rect_perimeter_lab' && Math.round(p.mode ?? 0) === 3) {
      if (Math.abs((p.a ?? 5) - 5) < 0.08) {
        return { kind: 'optimal', badge: 'CỰC ĐẠI ĐẲNG CHU', message: 'a = b = 5 (Hình vuông) ⇒ Diện tích đạt cực đại P²/16 = 25!' };
      }
    }
    if (
      (p.flipCopy ?? 0) >= 100 ||
      (p.foldPct ?? 0) >= 100 ||
      (p.tearPct ?? 0) >= 100 ||
      (p.mergePct ?? 0) >= 100 ||
      (p.slidePct ?? 0) >= 100
    ) {
      return { kind: 'complete', badge: 'HOÀN TẤT CHỨNG MINH', message: 'Mô hình hình học đã ghép khít 100% — ĐPCM đã được kiểm chứng trực quan!' };
    }
    return undefined;
  }

  // -------------------- 1. BLOCKS 3D --------------------
  private buildBlocks3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    if (variant === 'add_sub') {
      const a = Math.round(p.a ?? 7);
      const b = Math.round(p.b ?? 5);
      const isAdd = (p.mode ?? 1) >= 0;
      const res = isAdd ? a + b : a - b;
      const maxCount = Math.max(10, a, res);
      const spacing = 0.72;
      const startX = -((Math.min(10, maxCount) - 1) * spacing) * 0.5;

      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(10, maxCount) * spacing + 0.8, 0.14, 2.2),
        this.mat(0xe2e8f0, 0.9)
      );
      rail.position.set(0, -0.05, 0.35);
      this.contentGroup.add(rail);

      const drawCount = isAdd ? res : a;
      for (let i = 0; i < drawCount; i++) {
        const row = Math.floor(i / 10);
        const col = i % 10;
        let colHex = 0x38bdf8;
        let op = 0.95;
        if (isAdd) {
          colHex = i < a ? 0x3b82f6 : 0x10b981;
        } else {
          const removed = i >= Math.max(0, a - b);
          colHex = removed ? 0xfb923c : 0x3b82f6;
          op = removed ? 0.28 : 0.95;
        }
        const cube = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), this.mat(colHex, op));
        cube.position.set(startX + col * spacing, 0.32, row * 0.85);
        this.contentGroup.add(cube);
      }

      const p1 = new THREE.Vector3(startX + Math.min(9, Math.max(0, a - 1)) * spacing, 0.7, 0);
      const targetIdx = Math.max(0, res - 1);
      const p2 = new THREE.Vector3(
        startX + (targetIdx % 10) * spacing,
        0.7,
        Math.floor(targetIdx / 10) * 0.85
      );
      const mid = p1.clone().add(p2).multiplyScalar(0.5).add(new THREE.Vector3(0, 2.2, 0));
      this.addTubeCurve([p1, mid, p2], 0.06, isAdd ? 0x10b981 : 0xf97316);
      this.makeLabel(isAdd ? `+${b}` : `-${b}`, mid.clone().add(new THREE.Vector3(0, 0.4, 0)));
      this.makeLabel(`Kết quả: ${res}`, new THREE.Vector3(0, 2.4, -1.2), '#0284c7');

      const sign = isAdd ? '+' : '-';
      return {
        headline: `${a} ${sign} ${b} = ${res}`,
        detail: isAdd
          ? `Xếp ${a} khối xanh dương rồi ghép thêm ${b} khối xanh lá (đủ 10 sang hàng mới).`
          : `Từ ${a} khối ban đầu, làm mờ đi ${b} khối cam còn lại ${res} khối.`,
      };
    }

    if (variant === 'div_remainder') {
      const dividend = Math.round(p.dividend ?? 17);
      const divisor = Math.max(2, Math.round(p.divisor ?? 5));
      const q = Math.floor(dividend / divisor);
      const r = dividend % divisor;
      const step = 0.72;
      const ox = -((divisor - 1) * step) * 0.5;
      const oz = -((q) * step) * 0.5;
      for (let i = 0; i < dividend; i++) {
        const row = Math.floor(i / divisor);
        const col = i % divisor;
        const isRem = row >= q;
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(0.58, 0.58, 0.58),
          this.mat(isRem ? 0xf59e0b : 0x3b82f6, 0.94)
        );
        cube.position.set(ox + col * step, 0.3, oz + row * step);
        this.contentGroup.add(cube);
      }
      this.makeLabel(`${q} hàng đủ (${divisor} khối/hàng)`, new THREE.Vector3(0, 1.3, oz - 0.5), '#1d4ed8');
      this.makeLabel(`Dư r = ${r}`, new THREE.Vector3(0, 1.3, oz + (q + 0.6) * step), '#b45309');
      return {
        headline: `${dividend} = ${divisor} × ${q} + ${r}   (0 <= ${r} < ${divisor})`,
        detail: `Xếp được ${q} hàng đầy màu xanh và còn dư ${r} khối vàng ở hàng cuối.`,
      };
    }

    if (variant === 'average_level') {
      const vals = [p.v1 ?? 3, p.v2 ?? 8, p.v3 ?? 4];
      const avg = (vals[0] + vals[1] + vals[2]) / 3;
      const t = Math.max(0, Math.min(100, p.levelPct ?? 0)) / 100;
      const sc = 0.52;
      const xs = [-2.2, 0, 2.2];
      vals.forEach((v, i) => {
        const curV = v + (avg - v) * t;
        const h = Math.max(0.25, curV * sc);
        const col = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, h, 1.15),
          this.mat(t > 0.95 ? 0xf59e0b : 0x3b82f6, 0.92)
        );
        col.position.set(xs[i], h * 0.5, 0);
        this.contentGroup.add(col);
        this.makeLabel(fmt(curV, 1), new THREE.Vector3(xs[i], h + 0.45, 0));
      });
      this.addCylinderRod(
        new THREE.Vector3(-3.3, avg * sc, 0.8),
        new THREE.Vector3(3.3, avg * sc, 0.8),
        0.05,
        0x10b981
      );
      this.makeLabel(`Mức TB = ${fmt(avg)}`, new THREE.Vector3(3.4, avg * sc + 0.45, 0.8), '#047857');
      return {
        headline: `Trung bình cộng = (${vals.join(' + ')}) / 3 = ${fmt(avg)}`,
        detail: `San phẳng ${Math.round(t * 100)}%: tổng số khối vẫn giữ nguyên bằng ${fmt(vals[0] + vals[1] + vals[2])}.`,
      };
    }

    if (variant === 'mul_grid') {
      const rows = Math.max(1, Math.round(p.rows ?? 4));
      const cols = Math.max(1, Math.round(p.cols ?? 5));
      const step = 0.82;
      const ox = -((cols - 1) * step) * 0.5;
      const oz = -((rows - 1) * step) * 0.5;
      const palette = [0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xec4899, 0x06b6d4];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const block = new THREE.Mesh(
            new THREE.BoxGeometry(0.68, 0.52, 0.68),
            this.mat(palette[r % palette.length], 0.94)
          );
          block.position.set(ox + c * step, 0.28, oz + r * step);
          this.contentGroup.add(block);
        }
      }
      this.makeLabel(`${cols} cột`, new THREE.Vector3(0, 0.8, oz - 0.8), '#1d4ed8');
      this.makeLabel(`${rows} hàng`, new THREE.Vector3(ox - 1.0, 0.8, 0), '#047857');
      const total = rows * cols;
      return {
        headline: `${rows} × ${cols} = ${total}   |   ${total} : ${rows} = ${cols}`,
        detail: `Mỗi hàng ${cols} khối xếp ${rows} hàng = ${total} khối 3D.`,
      };
    }

    if (variant === 'stair_sequence' || variant === 'gauss_sum' || variant === 'progression') {
      const u1 = p.u1 ?? 1;
      const n = Math.max(2, Math.round(p.n ?? 5));
      const isGeo = variant === 'progression' && Math.round(p.isGeo ?? 1) === 1;
      const d = p.d ?? p.stepVal ?? 1;
      const vals: number[] = [];
      for (let i = 0; i < n; i++) {
        vals.push(isGeo ? u1 * Math.pow(d, i) : u1 + i * d);
      }
      const maxV = Math.max(...vals, 1);
      const scaleH = 4.2 / maxV;
      const step = 1.05;
      const ox = -((n - 1) * step) * 0.5;
      const sum = vals.reduce((acc, v) => acc + v, 0);

      vals.forEach((v, i) => {
        const h = Math.max(0.25, v * scaleH);
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.76, h, 0.76), this.mat(0x3b82f6, 0.92));
        col.position.set(ox + i * step, h * 0.5, 0);
        this.contentGroup.add(col);
        this.makeLabel(fmt(v, 1), new THREE.Vector3(ox + i * step, h + 0.42, 0), '#1e3a8a');

        if (variant === 'gauss_sum') {
          const twinV = vals[n - 1 - i];
          const th = Math.max(0.25, twinV * scaleH);
          const twin = new THREE.Mesh(
            new THREE.BoxGeometry(0.76, th, 0.76),
            this.mat(0xf59e0b, 0.42)
          );
          twin.position.set(ox + i * step, h + th * 0.5 + 0.05, 0);
          this.contentGroup.add(twin);
        }
      });

      const last = vals[vals.length - 1];
      if (variant === 'gauss_sum') {
        return {
          headline: `S = (${fmt(u1, 1)} + ${fmt(last, 1)}) × ${n} / 2 = ${fmt(sum)}`,
          detail: `Hai cầu thang xanh + vàng úp lại tạo hình chữ nhật cao ${fmt(u1 + last)} rộng ${n}.`,
        };
      }
      return {
        headline: `u_${n} = ${fmt(last)}   |   Tổng ${n} số = ${fmt(sum)}`,
        detail: isGeo ? `Cấp số nhân công bội q = ${fmt(d)}.` : `Cấp số cộng công sai d = ${fmt(d)}.`,
      };
    }

    if (variant === 'tree_planting') {
      const length = p.length ?? 20;
      const stepD = Math.max(1, p.stepD ?? 5);
      const count = Math.floor(length / stepD) + 1;
      const roadLen = 10;
      const road = new THREE.Mesh(new THREE.BoxGeometry(roadLen + 0.8, 0.2, 1.8), this.mat(0x64748b, 0.9));
      road.position.set(0, 0.1, 0);
      this.contentGroup.add(road);

      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        const x = -roadLen * 0.5 + t * roadLen;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.8, 10), this.mat(0x92400e));
        trunk.position.set(x, 0.6, 0);
        this.contentGroup.add(trunk);
        const crown = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.15, 14), this.mat(0x16a34a));
        crown.position.set(x, 1.45, 0);
        this.contentGroup.add(crown);
        this.makeLabel(String(i + 1), new THREE.Vector3(x, 2.35, 0), '#15803d');
      }

      return {
        headline: `Số khoảng = ${fmt(length / stepD, 1)}   =>   Số cây = ${count} cây`,
        detail: `Trồng cả 2 đầu đường dài ${length}m, mỗi khoảng ${stepD}m cần ${count} cây.`,
      };
    }

    if (variant === 'bar_linear' || variant === 'sum_diff' || variant === 'sum_ratio' || variant === 'diff_ratio') {
      if (variant === 'sum_diff') {
        const sum = p.sum ?? 24;
        const diff = Math.min(sum - 2, p.diff ?? 6);
        const big = (sum + diff) / 2;
        const small = (sum - diff) / 2;
        const scale = 8 / Math.max(big, 1);

        const smallW = small * scale;
        const diffW = diff * scale;

        const mSmall = new THREE.Mesh(new THREE.BoxGeometry(smallW, 0.7, 0.9), this.mat(0x10b981));
        mSmall.position.set(-4 + smallW * 0.5, 0.4, -0.75);
        this.contentGroup.add(mSmall);

        const mBigBase = new THREE.Mesh(new THREE.BoxGeometry(smallW, 0.7, 0.9), this.mat(0x3b82f6));
        mBigBase.position.set(-4 + smallW * 0.5, 0.4, 0.75);
        this.contentGroup.add(mBigBase);

        const mDiff = new THREE.Mesh(new THREE.BoxGeometry(diffW, 0.7, 0.9), this.mat(0xf59e0b));
        mDiff.position.set(-4 + smallW + diffW * 0.5 + 0.06, 0.4, 0.75);
        this.contentGroup.add(mDiff);

        this.makeLabel(`Số bé = ${fmt(small)}`, new THREE.Vector3(-4 + smallW * 0.5, 1.25, -0.75), '#047857');
        this.makeLabel(`Số lớn = ${fmt(big)}`, new THREE.Vector3(-4 + (smallW + diffW) * 0.5, 1.25, 0.75), '#1d4ed8');
        return {
          headline: `Số lớn = (${sum} + ${diff})/2 = ${fmt(big)}   |   Số bé = ${fmt(small)}`,
          detail: `Cắt phần hiệu màu vàng (${diff}) ra khỏi thanh dài thì 2 thanh xanh bằng nhau.`,
        };
      }

      if (variant === 'sum_ratio' || variant === 'diff_ratio') {
        const unitVal = p.unitVal ?? 7;
        const pParts = Math.round(p.p ?? 2);
        const qParts = Math.max(pParts + (variant === 'diff_ratio' ? 1 : 0), Math.round(p.q ?? 3));
        const segW = 7.5 / Math.max(pParts, qParts);

        for (let i = 0; i < pParts; i++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(segW - 0.08, 0.65, 0.85), this.mat(0x3b82f6));
          b.position.set(-3.75 + (i + 0.5) * segW, 0.35, -0.7);
          this.contentGroup.add(b);
        }
        for (let j = 0; j < qParts; j++) {
          const isExtra = variant === 'diff_ratio' && j >= pParts;
          const b = new THREE.Mesh(
            new THREE.BoxGeometry(segW - 0.08, 0.65, 0.85),
            this.mat(isExtra ? 0xf59e0b : 0x10b981)
          );
          b.position.set(-3.75 + (j + 0.5) * segW, 0.35, 0.7);
          this.contentGroup.add(b);
        }
        const valA = pParts * unitVal;
        const valB = qParts * unitVal;
        this.makeLabel(`A = ${pParts} phần (${valA})`, new THREE.Vector3(0, 1.2, -0.7), '#1d4ed8');
        this.makeLabel(`B = ${qParts} phần (${valB})`, new THREE.Vector3(0, 1.2, 0.7), '#047857');
        if (variant === 'diff_ratio') {
          return {
            headline: `Hiệu = ${valB - valA} (${qParts - pParts} phần)   =>   A = ${valA}, B = ${valB}`,
            detail: `Phần nhô ra màu vàng gồm ${qParts - pParts} khối bằng nhau, mỗi khối = ${unitVal}.`,
          };
        }
        return {
          headline: `Tổng = ${valA + valB} (${pParts + qParts} phần)   =>   A = ${valA}, B = ${valB}`,
          detail: `Mỗi khối bằng nhau có giá trị = ${unitVal}.`,
        };
      }

      const a = Math.max(1, Math.round(p.a ?? 3));
      const xVal = p.xVal ?? 5;
      const b = p.b ?? 6;
      const ax = a * xVal;
      const c = ax + b;
      const scale = 8.4 / Math.max(1, c);
      let cursor = -4.2;
      for (let i = 0; i < a; i++) {
        const sw = xVal * scale;
        const box = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.15, sw - 0.06), 0.75, 1.0), this.mat(0x3b82f6));
        box.position.set(cursor + sw * 0.5, 0.42, 0);
        this.contentGroup.add(box);
        this.makeLabel(`x=${xVal}`, new THREE.Vector3(cursor + sw * 0.5, 1.25, 0), '#1d4ed8');
        cursor += sw;
      }
      if (b > 0) {
        const bw = b * scale;
        const boxB = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.75, 1.0), this.mat(0xf59e0b));
        boxB.position.set(cursor + bw * 0.5, 0.42, 0);
        this.contentGroup.add(boxB);
        this.makeLabel(`b=${b}`, new THREE.Vector3(cursor + bw * 0.5, 1.25, 0), '#b45309');
      }
      return {
        headline: `${a} × x + ${b} = ${c}   =>   x = (${c} - ${b}) : ${a} = ${xVal}`,
        detail: `Tổng độ dài thanh = ${c}; lấy ${c} trừ phần cam ${b} còn ${ax}, chia đều ${a} phần được ${xVal}.`,
      };
    }

    if (variant === 'bernoulli_bars') {
      const n = Math.max(2, Math.min(12, Math.round(p.n ?? 6)));
      const prob = Math.max(0.05, Math.min(0.95, p.pProb ?? p.p ?? 0.5));
      const kTarget = Math.max(0, Math.min(n, Math.round(p.kTarget ?? Math.round(n * prob))));
      const comb = (nn: number, kk: number): number => {
        let res = 1;
        for (let i = 1; i <= kk; i++) {
          res = (res * (nn - kk + i)) / i;
        }
        return res;
      };
      const probs: number[] = [];
      let maxP = 0.001;
      for (let i = 0; i <= n; i++) {
        const pi = comb(n, i) * Math.pow(prob, i) * Math.pow(1 - prob, n - i);
        probs.push(pi);
        if (pi > maxP) maxP = pi;
      }
      const spacing = Math.min(0.95, 7.2 / (n + 1));
      const startX = -(n * spacing) * 0.5;
      for (let i = 0; i <= n; i++) {
        const h = Math.max(0.18, (probs[i] / maxP) * 4.1);
        const isSel = i === kTarget;
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(spacing * 0.72, h, 0.8),
          this.mat(isSel ? 0xf59e0b : 0x3b82f6, isSel ? 0.96 : 0.78)
        );
        const xPos = startX + i * spacing;
        bar.position.set(xPos, h * 0.5, 0);
        this.contentGroup.add(bar);
        if (isSel || i === 0 || i === n || i === Math.round(n * prob)) {
          this.makeLabel(
            isSel ? `k=${i} (${fmt(probs[i] * 100, 1)}%)` : `${i}`,
            new THREE.Vector3(xPos, h + 0.42, 0),
            isSel ? '#b45309' : '#1e3a8a',
            'rgba(255,255,255,0.88)',
            0.78
          );
        }
      }
      const expX = startX + n * prob * spacing;
      this.addCylinderRod(
        new THREE.Vector3(expX, 0, -0.7),
        new THREE.Vector3(expX, 4.4, -0.7),
        0.045,
        0x10b981
      );
      this.makeLabel(`E[X]=${fmt(n * prob, 2)}`, new THREE.Vector3(expX, 4.75, -0.7), '#047857');
      const pk = probs[kTarget] ?? 0;
      return {
        headline: `P(X = ${kTarget}) = C(${n},${kTarget})·${fmt(prob, 2)}^${kTarget}·${fmt(1 - prob, 2)}^${n - kTarget} ≈ ${fmt(pk * 100, 2)}%`,
        detail: `Kỳ vọng E[X] = np = ${fmt(n * prob, 2)} (cọc xanh lá) | Phương sai D[X] = ${fmt(n * prob * (1 - prob), 2)}.`,
      };
    }

    if (variant === 'sum_squares_pyramids') {
      const n = Math.max(2, Math.min(6, Math.round(p.n ?? 4)));
      const assemble = Math.max(0, Math.min(100, p.assemble ?? 45)) / 100;
      const cell = 0.62;
      const sumSq = (n * (n + 1) * (2 * n + 1)) / 6;

      const g1 = new THREE.Group();
      const g2 = new THREE.Group();
      const g3 = new THREE.Group();
      for (let k = 1; k <= n; k++) {
        const y = (n - k) * cell + cell * 0.5;
        for (let ix = 0; ix < k; ix++) {
          for (let iz = 0; iz < k; iz++) {
            const b1 = new THREE.Mesh(
              new THREE.BoxGeometry(cell * 0.92, cell * 0.92, cell * 0.92),
              this.mat(0x3b82f6, 0.9)
            );
            b1.position.set(ix * cell, y, iz * cell);
            g1.add(b1);

            const b2 = new THREE.Mesh(
              new THREE.BoxGeometry(cell * 0.92, cell * 0.92, cell * 0.92),
              this.mat(0x10b981, 0.88)
            );
            b2.position.set(ix * cell, y, iz * cell);
            g2.add(b2);

            const b3 = new THREE.Mesh(
              new THREE.BoxGeometry(cell * 0.92, cell * 0.92, cell * 0.92),
              this.mat(0xf59e0b, 0.88)
            );
            b3.position.set(ix * cell, y, iz * cell);
            g3.add(b3);
          }
        }
      }
      const sep = (1 - assemble) * 2.15;
      const centerOff = -(n * cell) * 0.5;
      g1.position.set(centerOff - sep * 0.9, 0, centerOff);
      g2.rotation.z = Math.PI * assemble;
      g2.position.set(centerOff + (n - 1) * cell * assemble + sep * 0.2, n * cell * assemble + sep * 0.55, centerOff);
      g3.rotation.x = Math.PI * assemble;
      g3.position.set(centerOff + n * cell * 0.5 + sep * 1.15, n * cell * assemble + sep * 0.15, centerOff + (n - 1) * cell * assemble);

      this.contentGroup.add(g1, g2, g3);
      this.makeLabel(`3 × (1²+…+${n}²) = ${3 * sumSq}`, new THREE.Vector3(0, n * cell + 1.15, 0), '#1d4ed8');
      return {
        headline: `1² + 2² + … + ${n}² = ${n}·${n + 1}·${2 * n + 1} / 6 = ${sumSq}`,
        detail: `3 kim tự tháp (xanh dương, xanh lá, vàng) cùng có ${sumSq} khối ghép khít thành nửa hộp ${n}×${n + 1}×${2 * n + 1} (${3 * sumSq} khối)!`,
        specialState:
          assemble >= 0.99
            ? { kind: 'complete', badge: 'GHÉP KHÍT 3 KIM TỰ THÁP', message: `3·∑k² = n(n+1)(2n+1)/2 = ${3 * sumSq} ⇒ ∑k² = ${sumSq}!` }
            : undefined,
      };
    }

    if (variant === 'sum_cubes_squares') {
      const n = Math.max(2, Math.min(6, Math.round(p.n ?? 4)));
      const T = (n * (n + 1)) / 2;
      const sc = 4.6 / T;
      const ox = -T * sc * 0.5;
      const oy = 0.55 - T * sc * 0.5;
      const palette = [0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xef4444, 0x06b6d4];
      let sumCubes = 0;
      for (let k = 1; k <= n; k++) {
        sumCubes += k * k * k;
        const tPrev = ((k - 1) * k) / 2;
        const col = palette[(k - 1) % palette.length];
        const corner = new THREE.Mesh(
          new THREE.BoxGeometry(k * sc * 0.95, k * sc * 0.95, 0.08),
          this.mat(col, 0.92)
        );
        corner.position.set(ox + (tPrev + k * 0.5) * sc, oy + (tPrev + k * 0.5) * sc, 0);
        this.contentGroup.add(corner);
        if (k > 1) {
          const topBand = new THREE.Mesh(
            new THREE.BoxGeometry(tPrev * sc * 0.97, k * sc * 0.95, 0.06),
            this.mat(col, 0.72)
          );
          topBand.position.set(ox + tPrev * 0.5 * sc, oy + (tPrev + k * 0.5) * sc, 0);
          this.contentGroup.add(topBand);

          const rightBand = new THREE.Mesh(
            new THREE.BoxGeometry(k * sc * 0.95, tPrev * sc * 0.97, 0.06),
            this.mat(col, 0.72)
          );
          rightBand.position.set(ox + (tPrev + k * 0.5) * sc, oy + tPrev * 0.5 * sc, 0);
          this.contentGroup.add(rightBand);
        }
        this.makeLabel(`${k}³`, corner.position.clone().add(new THREE.Vector3(0, 0, 0.12)), '#0f172a', 'rgba(255,255,255,0.88)', 0.68);
      }
      this.makeLabel(`Cạnh hình vuông = 1+…+${n} = ${T}`, new THREE.Vector3(0, oy - 0.48, 0), '#1d4ed8');
      return {
        headline: `1³ + 2³ + … + ${n}³ = ${sumCubes} = (1 + 2 + … + ${n})² = ${T}²`,
        detail: `Mỗi dải chữ L màu thứ k có diện tích đúng bằng k² + 2·k·T_{k-1} = k³, ghép khít thành hình vuông cạnh ${T}!`,
        specialState: { kind: 'equality', badge: 'ĐẲNG THỨC NICOMACHUS', message: `Tổng diện tích ${n} dải chữ L = ${sumCubes} = ${T}² khớp tuyệt đối!` },
      };
    }

    if (variant === 'prime_divisors') {
      const e1 = Math.max(1, Math.min(4, Math.round(p.m ?? 3)));
      const e2 = Math.max(1, Math.min(3, Math.round(p.n ?? 2)));
      const p1 = Math.max(2, Math.round(p.base ?? 2));
      const p2 = p1 === 2 ? 3 : 2;
      const nVal = Math.pow(p1, e1) * Math.pow(p2, e2);
      const tau = (e1 + 1) * (e2 + 1);
      let sigma = 0;
      const cols = e1 + 1;
      const rows = e2 + 1;
      const gap = 1.15;
      const ox = -((cols - 1) * gap) * 0.5;
      const oz = -((rows - 1) * gap) * 0.5;
      for (let i = 0; i <= e1; i++) {
        for (let j = 0; j <= e2; j++) {
          const dVal = Math.pow(p1, i) * Math.pow(p2, j);
          sigma += dVal;
          const h = Math.max(0.32, Math.pow(dVal / Math.max(1, nVal), 0.45) * 3.2);
          const col = i === e1 && j === e2 ? 0xf59e0b : (i + j) % 2 === 0 ? 0x3b82f6 : 0x10b981;
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.82, h, 0.82), this.mat(col, 0.88));
          mesh.position.set(ox + i * gap, h * 0.5, oz + j * gap);
          this.contentGroup.add(mesh);
          this.makeLabel(`${dVal}`, new THREE.Vector3(ox + i * gap, h + 0.36, oz + j * gap), '#0f172a', 'rgba(255,255,255,0.88)', 0.72);
        }
      }
      return {
        headline: `n = ${p1}^${e1} · ${p2}^${e2} = ${nVal}   |   τ(n) = (${e1}+1)(${e2}+1) = ${tau} ước`,
        detail: `Mỗi ô lưới (i, j) là một ước dương ${p1}^i·${p2}^j; tổng các ước σ(n) = ${sigma}.`,
      };
    }

    // power_towers
    const base = Math.round(p.base ?? 2);
    const m = Math.round(p.m ?? 3);
    const n = Math.round(p.n ?? 2);
    const v1 = Math.pow(base, m);
    const v2 = Math.pow(base, n);
    const v3 = Math.pow(base, m + n);
    const maxV = Math.max(1, v3);
    const items = [
      { lb: `${base}^${m}=${v1}`, v: v1, x: -2.8, col: 0x3b82f6 },
      { lb: `${base}^${n}=${v2}`, v: v2, x: 0, col: 0x10b981 },
      { lb: `${base}^${m + n}=${v3}`, v: v3, x: 2.8, col: 0xf59e0b },
    ];
    for (const it of items) {
      const h = Math.max(0.35, Math.pow(it.v / maxV, maxV > 120 ? 0.42 : 0.7) * 4.5);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(1.3, h, 1.3), this.mat(it.col, 0.85));
      tower.position.set(it.x, h * 0.5, 0);
      this.contentGroup.add(tower);
      this.makeLabel(it.lb, new THREE.Vector3(it.x, h + 0.5, 0));
    }
    return {
      headline: `${base}^${m} · ${base}^${n} = ${base}^(${m}+${n}) = ${v3}`,
      detail: `Kiểm chứng: ${v1} × ${v2} = ${v1 * v2}.`,
    };
  }

  // -------------------- 2. FRACTION & BAYES 3D --------------------
  private buildFraction3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    if (variant === 'geometric_series_2d') {
      const steps = Math.max(1, Math.min(9, Math.round(p.n ?? 6)));
      const mode = Math.round(p.mode ?? 0);
      const size = 4.6;
      const ox = -size * 0.5;
      const oy = 0.55 - size * 0.5;

      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(size, size, 0.04)),
        new THREE.LineBasicMaterial({ color: 0x334155 })
      );
      border.position.set(0, 0.55, 0);
      this.contentGroup.add(border);

      const palette = [0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6, 0x06b6d4, 0xec4899, 0x6366f1, 0x14b8a6, 0xf97316];
      if (mode === 1) {
        let rx = ox;
        let ry = oy;
        let rw = size;
        let partial = 0;
        for (let k = 1; k <= steps; k++) {
          const half = rw * 0.5;
          partial += Math.pow(0.25, k);
          const mainSq = new THREE.Mesh(new THREE.BoxGeometry(half * 0.96, half * 0.96, 0.06), this.mat(0x2563eb, 0.88));
          mainSq.position.set(rx + half * 0.5, ry + half * 0.5, 0);
          this.contentGroup.add(mainSq);

          const sib1 = new THREE.Mesh(new THREE.BoxGeometry(half * 0.96, half * 0.96, 0.04), this.mat(0x94a3b8, 0.24));
          sib1.position.set(rx + half * 1.5, ry + half * 0.5, 0);
          this.contentGroup.add(sib1);

          const sib2 = new THREE.Mesh(new THREE.BoxGeometry(half * 0.96, half * 0.96, 0.04), this.mat(0x94a3b8, 0.24));
          sib2.position.set(rx + half * 0.5, ry + half * 1.5, 0);
          this.contentGroup.add(sib2);

          if (k <= 3) {
            this.makeLabel(`1/${Math.pow(4, k)}`, mainSq.position.clone().add(new THREE.Vector3(0, 0, 0.1)), '#ffffff', 'rgba(30,64,175,0.82)', 0.72);
          }
          rx += half;
          ry += half;
          rw = half;
        }
        return {
          headline: `1/4 + 1/16 + … + 1/${Math.pow(4, steps)} = ${fmt(partial, 5)}  →  1/3 ≈ 0.33333`,
          detail: `Ở mỗi tầng, hình vuông xanh chiếm đúng 1/3 chữ L gồm 3 ô bằng nhau ⇒ tổng vô hạn bằng đúng 1/3 hình vuông đơn vị!`,
        };
      }

      let rx = ox;
      let ry = oy;
      let rw = size;
      let rh = size;
      let partial = 0;
      for (let k = 1; k <= steps; k++) {
        partial += Math.pow(0.5, k);
        const col = palette[(k - 1) % palette.length];
        let bx = 0;
        let by = 0;
        let bw = 0;
        let bh = 0;
        if (k % 2 === 1) {
          bw = rw * 0.5;
          bh = rh;
          bx = rx + bw * 0.5;
          by = ry + bh * 0.5;
          rx += bw;
          rw -= bw;
        } else {
          bw = rw;
          bh = rh * 0.5;
          bx = rx + bw * 0.5;
          by = ry + bh * 0.5;
          ry += bh;
          rh -= bh;
        }
        const tile = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.97, bh * 0.97, 0.06), this.mat(col, 0.84));
        tile.position.set(bx, by, 0);
        this.contentGroup.add(tile);
        if (k <= 5) {
          this.makeLabel(`1/${Math.pow(2, k)}`, new THREE.Vector3(bx, by, 0.1), '#0f172a', 'rgba(255,255,255,0.88)', 0.72);
        }
      }
      const rem = 1 - partial;
      return {
        headline: `S_${steps} = 1/2 + 1/4 + … + 1/${Math.pow(2, steps)} = ${fmt(partial, 5)}   |   Còn trống = ${fmt(rem, 5)}`,
        detail: `Tăng số bước n: phần trống giảm một nửa sau mỗi bước (1/2ⁿ → 0), lấp đầy đúng 1 hình vuông đơn vị!`,
        specialState:
          steps >= 8
            ? { kind: 'complete', badge: 'HỘI TỤ VỀ 1', message: `Sai số |1 - S_${steps}| = 1/${Math.pow(2, steps)} ≈ ${fmt(rem, 5)} tiến về 0!` }
            : undefined,
      };
    }

    if (variant === 'percentage' || variant === 'bayes_blocks') {
      const isBayes = variant === 'bayes_blocks';
      const pA = isBayes ? (p.pA ?? 10) / 100 : (p.pct ?? 75) / 100;
      const pBA = isBayes ? (p.pBGivenA ?? 90) / 100 : 1;
      const pBNotA = isBayes ? (p.pBGivenNotA ?? 20) / 100 : 0;

      const countA = Math.round(pA * 100);
      const countAB = Math.round(countA * pBA);
      const countNotAB = Math.round((100 - countA) * pBNotA);

      const step = 0.62;
      const off = -4.5 * step;
      for (let i = 0; i < 100; i++) {
        const r = Math.floor(i / 10);
        const c = i % 10;
        let colHex = 0xe2e8f0;
        let h = 0.2;
        if (!isBayes) {
          if (i < countA) {
            colHex = 0x3b82f6;
            h = 0.42;
          }
        } else {
          if (i < countAB) {
            colHex = 0xf59e0b;
            h = 0.52;
          } else if (i < countA) {
            colHex = 0x3b82f6;
            h = 0.34;
          } else if (i < countA + countNotAB) {
            colHex = 0xef4444;
            h = 0.48;
          }
        }
        const tile = new THREE.Mesh(new THREE.BoxGeometry(0.52, h, 0.52), this.mat(colHex, 0.94));
        tile.position.set(off + c * step, h * 0.5, off + r * step);
        this.contentGroup.add(tile);
      }

      if (!isBayes) {
        const pct = Math.round(pA * 100);
        return {
          headline: `${pct}% = ${pct}/100 = ${fmt(pA)}`,
          detail: `Đã tô nổi ${pct} khối trên bảng 100 ô chuẩn.`,
        };
      }
      const post = countAB + countNotAB > 0 ? (countAB / (countAB + countNotAB)) * 100 : 0;
      return {
        headline: `P(A|B) = ${countAB} / (${countAB} + ${countNotAB}) ≈ ${fmt(post, 1)}%`,
        detail: `Trong 100 mẫu: ${countAB} ca đúng A∩B (vàng) và ${countNotAB} ca dương tính giả (đỏ).`,
      };
    }

    const a = Math.max(1, Math.round(p.a ?? 1));
    const b = Math.max(2, Math.round(p.b ?? 2));
    const c = Math.max(1, Math.round(p.c ?? 1));
    const d = Math.max(2, Math.round(p.d ?? 3));
    const common = b * d;
    const n1 = a * d;
    const n2 = c * b;
    const sum = n1 + n2;
    const g = gcd(sum, common);

    const drawPie3D = (cx: number, cz: number, num: number, den: number, colFill: number, label: string) => {
      const r = 1.45;
      const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.14, 36), this.mat(0xe2e8f0, 0.7));
      baseDisc.position.set(cx, 0.08, cz);
      this.contentGroup.add(baseDisc);

      const anglePer = (Math.PI * 2) / den;
      const filled = Math.min(den, num);
      for (let i = 0; i < filled; i++) {
        const a1 = i * anglePer + 0.03;
        const a2 = (i + 1) * anglePer - 0.03;
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        const segs = 12;
        for (let k = 0; k <= segs; k++) {
          const ang = a1 + ((a2 - a1) * k) / segs;
          shape.lineTo(r * 0.94 * Math.cos(ang), r * 0.94 * Math.sin(ang));
        }
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: false });
        const wedge = new THREE.Mesh(geo, this.mat(colFill, 0.94));
        wedge.rotation.x = -Math.PI / 2;
        wedge.position.set(cx, 0.16, cz);
        this.contentGroup.add(wedge);
      }
      this.makeLabel(label, new THREE.Vector3(cx, 1.0, cz));
    };

    drawPie3D(-3.3, -0.4, a, b, 0x3b82f6, `${a}/${b} = ${n1}/${common}`);
    drawPie3D(0, -0.4, c, d, 0x10b981, `${c}/${d} = ${n2}/${common}`);
    drawPie3D(3.3, -0.4, Math.min(common, sum), common, 0xf59e0b, `Tổng ${sum}/${common}`);

    return {
      headline: `${a}/${b} + ${c}/${d} = ${n1}/${common} + ${n2}/${common} = ${sum}/${common}${g > 1 ? ` = ${sum / g}/${common / g}` : ''}`,
      detail: `Giá trị thập phân ≈ ${fmt(sum / common, 3)}.`,
    };
  }

  // -------------------- 3. MOTION 3D --------------------
  private buildMotion3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    const roadLen = 10.5;
    const prog = Math.max(0, Math.min(100, p.progress ?? 100)) / 100;

    if (variant === 'river_current') {
      // Pure 3D River channel + two green grassy riverbanks (no asphalt road, no car wheels)
      const river = new THREE.Mesh(
        new THREE.BoxGeometry(roadLen, 0.22, 2.5),
        this.mat(0x0284c7, 0.78)
      );
      river.position.set(0, 0.11, 0);
      this.contentGroup.add(river);

      for (const bankZ of [-1.62, 1.62]) {
        const bank = new THREE.Mesh(
          new THREE.BoxGeometry(roadLen, 0.3, 0.75),
          this.mat(0x22c55e, 0.88)
        );
        bank.position.set(0, 0.15, bankZ);
        this.contentGroup.add(bank);
      }

      const vBoat = Math.max(8, p.vBoat ?? 20);
      const vWater = Math.max(1, Math.min(vBoat - 2, p.vWater ?? 4));
      const vDown = vBoat + vWater;
      const vUp = vBoat - vWater;

      // Flowing water current arrows (left -> right)
      for (const rx of [-3.6, -1.2, 1.2, 3.6]) {
        this.addArrow3D(
          new THREE.Vector3(rx - 0.55, 0.26, 0),
          new THREE.Vector3(rx + 0.55, 0.26, 0),
          0xe0f2fe,
          0.038
        );
      }
      this.makeLabel(`Dòng nước chảy → (v_nước = ${vWater} km/h)`, new THREE.Vector3(0, 0.55, 0), '#0369a1');

      const buildBoat = (x: number, z: number, hullColor: number, dirSign: number) => {
        const grp = new THREE.Group();
        // Boat hull
        const hull = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 0.54), this.mat(hullColor));
        hull.position.set(0, 0.22, 0);
        grp.add(hull);
        // Pointed bow (cone rotated horizontally)
        const bow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.45, 4), this.mat(hullColor));
        bow.rotation.z = dirSign > 0 ? -Math.PI / 2 : Math.PI / 2;
        bow.rotation.y = Math.PI / 4;
        bow.position.set(dirSign * 0.78, 0.22, 0);
        grp.add(bow);
        // White cabin + mast & sail
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.36), this.mat(0xf8fafc));
        cabin.position.set(-0.18 * dirSign, 0.46, 0);
        grp.add(cabin);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 10), this.mat(0x475569));
        mast.position.set(0.12 * dirSign, 0.72, 0);
        grp.add(mast);
        const sail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.52, 0.34), this.mat(0xfef3c7, 0.94));
        sail.position.set(0.16 * dirSign, 0.82, 0);
        grp.add(sail);
        grp.position.set(x, 0.16, z);
        this.contentGroup.add(grp);
      };

      // Downstream boat (green, top lane z = -0.7, pushed forward by current)
      const xDown = -4.2 + prog * 8.4;
      buildBoat(xDown, -0.7, 0x10b981, 1);
      // Green velocity arrow (v_thuyền + v_nước)
      this.addArrow3D(
        new THREE.Vector3(xDown + 0.95, 0.45, -0.7),
        new THREE.Vector3(xDown + 0.95 + Math.min(2.0, vDown * 0.06), 0.45, -0.7),
        0x10b981,
        0.045
      );
      this.makeLabel(`Xuôi dòng: ${vBoat}+${vWater}=${vDown} km/h`, new THREE.Vector3(xDown, 1.55, -0.7), '#047857');

      // Upstream boat (red, bottom lane z = +0.7, slowed by opposing current)
      const upSpan = 8.4 * (vUp / Math.max(1, vDown));
      const xUp = 4.2 - prog * upSpan;
      buildBoat(xUp, 0.7, 0xef4444, -1);
      // Red forward boat arrow vs cyan opposing water drag arrow
      this.addArrow3D(
        new THREE.Vector3(xUp - 0.95, 0.45, 0.7),
        new THREE.Vector3(xUp - 0.95 - Math.min(1.6, vUp * 0.06), 0.45, 0.7),
        0xef4444,
        0.045
      );
      this.makeLabel(`Ngược dòng: ${vBoat}-${vWater}=${vUp} km/h`, new THREE.Vector3(xUp, 1.55, 0.7), '#dc2626');

      return {
        headline: `Xuôi dòng = ${vBoat}+${vWater} = ${vDown} km/h  |  Ngược dòng = ${vBoat}-${vWater} = ${vUp} km/h`,
        detail: `Cùng thời gian, thuyền xuôi dòng (xanh) đi xa hơn thuyền ngược dòng (đỏ). v_nước = (${vDown} - ${vUp})/2 = ${fmt((vDown - vUp) * 0.5, 1)} km/h.`,
      };
    }

    const road = new THREE.Mesh(new THREE.BoxGeometry(roadLen, 0.18, 2.2), this.mat(0x334155));
    road.position.set(0, 0.09, 0);
    this.contentGroup.add(road);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(roadLen - 0.4, 0.03, 0.12), this.mat(0xfef08a));
    stripe.position.set(0, 0.19, 0);
    this.contentGroup.add(stripe);

    const buildCar = (x: number, z: number, color: number, dirSign: number) => {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.38, 0.64), this.mat(color));
      body.position.y = 0.34;
      grp.add(body);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.3, 0.52), this.mat(0xe0f2fe));
      cabin.position.set(-0.06 * dirSign, 0.66, 0);
      grp.add(cabin);
      for (const wx of [-0.34, 0.34]) {
        for (const wz of [-0.33, 0.33]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14), this.mat(0x0f172a));
          w.rotation.x = Math.PI / 2;
          w.position.set(wx, 0.16, wz);
          grp.add(w);
        }
      }
      grp.position.set(x, 0.18, z);
      this.contentGroup.add(grp);
    };

    if (variant === 'two_cars_meet') {
      const dist = p.dist ?? 180;
      const v1 = p.v1 ?? 40;
      const v2 = p.v2 ?? 50;
      const tMeet = dist / (v1 + v2);
      const meetFrac = v1 / (v1 + v2);
      const meetX = -4.6 + meetFrac * 9.2;

      const x1 = -4.6 + prog * (meetX - -4.6);
      const x2 = 4.6 - prog * (4.6 - meetX);
      buildCar(x1, -0.45, 0x3b82f6, 1);
      buildCar(x2, 0.45, 0x10b981, -1);

      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 12), this.mat(0xf59e0b));
      beacon.position.set(meetX, 1.0, 0);
      this.contentGroup.add(beacon);
      this.makeLabel(`Gặp tại km ${fmt(v1 * tMeet)}`, new THREE.Vector3(meetX, 2.2, 0), '#b45309');
      return {
        headline: `t_gặp = ${dist} / (${v1} + ${v2}) = ${fmt(tMeet)} giờ`,
        detail: `Điểm gặp nhau cách A đúng ${fmt(v1 * tMeet)} km (${Math.round(prog * 100)}% mô phỏng).`,
      };
    }

    if (variant === 'two_cars_chase') {
      const gap = p.gap ?? 40;
      const v1 = Math.max(25, p.v1 ?? 60);
      const v2 = Math.min(v1 - 5, p.v2 ?? 40);
      const tChase = gap / (v1 - v2);
      const totalDist1 = v1 * tChase;
      const sc = 9.0 / Math.max(1, totalDist1);
      const xStart2 = -4.5 + gap * sc;
      const xCatch = 4.5;
      const x1 = -4.5 + prog * (xCatch - -4.5);
      const x2 = xStart2 + prog * (xCatch - xStart2);
      buildCar(x1, -0.45, 0x3b82f6, 1);
      buildCar(x2, 0.45, 0x10b981, 1);
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 12), this.mat(0xf59e0b));
      beacon.position.set(xCatch, 1.0, 0);
      this.contentGroup.add(beacon);
      this.makeLabel(`Đuổi kịp sau ${fmt(tChase)}h`, new THREE.Vector3(xCatch - 0.6, 2.2, 0), '#b45309');
      return {
        headline: `t_đuổi kịp = ${gap} / (${v1} - ${v2}) = ${fmt(tChase)} giờ`,
        detail: `Xe sau đi ${fmt(totalDist1)} km để bắt kịp xe trước (${Math.round(prog * 100)}%).`,
      };
    }

    const v = p.v ?? 50;
    const t = p.t ?? 2.5;
    const totalS = v * t;
    const curX = -4.6 + prog * 9.2;
    buildCar(curX, 0, 0xf59e0b, 1);
    this.addArrow3D(new THREE.Vector3(curX + 0.65, 0.55, 0), new THREE.Vector3(curX + 1.55, 0.55, 0), 0x10b981);
    this.makeLabel(`v=${v} km/h | S=${fmt(totalS * prog)} km`, new THREE.Vector3(curX, 1.45, 0));
    return {
      headline: `S = ${v} × ${t} = ${fmt(totalS)} km`,
      detail: `Tại ${Math.round(prog * 100)}% hành trình: đã đi ${fmt(totalS * prog)} km.`,
    };
  }

  // -------------------- 4. POLYGON 3D & GEOMETRY PROOFS --------------------
  private buildPolygon3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    if (variant === 'pick_lattice_2d') {
      const w = Math.max(2, Math.min(6, Math.round(p.w ?? 4)));
      const h = Math.max(2, Math.min(5, Math.round(p.h ?? 3)));
      const apexShift = Math.max(0, Math.min(w, Math.round(p.apexShift ?? 1)));
      const verts: Array<[number, number]> =
        apexShift === w
          ? [[0, 0], [w, 0], [w, h], [0, Math.max(1, h - 1)]]
          : [[0, 0], [w, 0], [w, Math.max(1, h - 1)], [apexShift, h]];

      const sc = 0.78;
      const ox = -3.0 * sc;
      const oy = 0.55 - 2.5 * sc;
      const toVec = (ix: number, iy: number, z = 0) => new THREE.Vector3(ox + ix * sc, oy + iy * sc, z);

      const shape = new THREE.Shape();
      verts.forEach(([vx, vy], idx) => {
        const v = toVec(vx, vy);
        if (idx === 0) shape.moveTo(v.x, v.y);
        else shape.lineTo(v.x, v.y);
      });
      shape.closePath();
      this.contentGroup.add(
        new THREE.Mesh(
          new THREE.ShapeGeometry(shape),
          new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.18, side: THREE.DoubleSide })
        )
      );

      let boundaryB = 0;
      let twiceArea = 0;
      for (let i = 0; i < verts.length; i++) {
        const [x1, y1] = verts[i];
        const [x2, y2] = verts[(i + 1) % verts.length];
        this.addCylinderRod(toVec(x1, y1, 0.02), toVec(x2, y2, 0.02), 0.045, 0x2563eb);
        boundaryB += gcd(Math.abs(x2 - x1), Math.abs(y2 - y1));
        twiceArea += x1 * y2 - x2 * y1;
      }
      const exactArea = Math.abs(twiceArea) * 0.5;
      const interiorI = Math.round(exactArea + 1 - boundaryB * 0.5);

      const pointOnSegment = (px: number, py: number, x1: number, y1: number, x2: number, y2: number): boolean => {
        const cross = (px - x1) * (y2 - y1) - (py - y1) * (x2 - x1);
        if (cross !== 0) return false;
        return px >= Math.min(x1, x2) && px <= Math.max(x1, x2) && py >= Math.min(y1, y2) && py <= Math.max(y1, y2);
      };
      const pointInside = (px: number, py: number): boolean => {
        let inside = false;
        for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
          const [xi, yi] = verts[i];
          const [xj, yj] = verts[j];
          const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
          if (intersect) inside = !inside;
        }
        return inside;
      };

      for (let gx = 0; gx <= 6; gx++) {
        for (let gy = 0; gy <= 5; gy++) {
          let onB = false;
          for (let i = 0; i < verts.length; i++) {
            const [x1, y1] = verts[i];
            const [x2, y2] = verts[(i + 1) % verts.length];
            if (pointOnSegment(gx, gy, x1, y1, x2, y2)) {
              onB = true;
              break;
            }
          }
          const isIn = !onB && pointInside(gx, gy);
          const col = onB ? 0xf59e0b : isIn ? 0x10b981 : 0x94a3b8;
          const rad = onB || isIn ? 0.11 : 0.045;
          this.addPointSphere(toVec(gx, gy, 0.05), rad, col);
        }
      }

      const pickArea = interiorI + boundaryB * 0.5 - 1;
      return {
        headline: `Định lý Pick: S = I + B/2 - 1 = ${interiorI} + ${boundaryB}/2 - 1 = ${fmt(pickArea, 1)} (Chuẩn = ${fmt(exactArea, 1)})`,
        detail: `Chấm xanh lá là ${interiorI} điểm lưới bên trong (I), chấm vàng là ${boundaryB} điểm lưới trên biên (B).`,
        specialState: { kind: 'equality', badge: 'KHỚP ĐỊNH LÝ PICK', message: `Công thức Pick (${fmt(pickArea, 1)}) trùng khớp 100% diện tích đa giác!` },
      };
    }

    if (variant === 'rect_perimeter_lab') {
      const mode = Math.round(p.mode ?? 0);
      const a = Math.max(1.5, Math.min(7, p.a ?? 5));
      const b = Math.max(1.5, Math.min(5, p.b ?? 3));
      const unfold = Math.max(0, Math.min(100, p.unfold ?? 65)) / 100;

      if (mode === 1) {
        // Diagonal Pythagoras inside Rectangle / Square
        const sc = 0.72;
        const w = a * sc;
        const h = b * sc;
        const A = new THREE.Vector3(-w * 0.5, -h * 0.5, 0);
        const B = new THREE.Vector3(w * 0.5, -h * 0.5, 0);
        const C = new THREE.Vector3(w * 0.5, h * 0.5, 0);
        const D = new THREE.Vector3(-w * 0.5, h * 0.5, 0);
        this.pointLabels.add({A,B,C,D});
        const sh = new THREE.Shape();
        sh.moveTo(A.x, A.y); sh.lineTo(B.x, B.y); sh.lineTo(C.x, C.y); sh.lineTo(D.x, D.y); sh.closePath();
        this.contentGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.16, side: THREE.DoubleSide })));
        const triSh = new THREE.Shape();
        triSh.moveTo(A.x, A.y); triSh.lineTo(B.x, B.y); triSh.lineTo(C.x, C.y); triSh.closePath();
        this.contentGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(triSh), new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.28, side: THREE.DoubleSide })));
        this.addCylinderRod(A, B, 0.05, 0x2563eb);
        this.addCylinderRod(B, C, 0.05, 0x059669);
        this.addCylinderRod(C, D, 0.03, 0x94a3b8);
        this.addCylinderRod(D, A, 0.03, 0x94a3b8);
        this.addCylinderRod(A, C, 0.068, 0xf59e0b);
        [A, B, C, D].forEach((pt) => this.addPointSphere(pt, 0.11, 0x1e293b));
        const diag = Math.hypot(a, b);
        this.makeLabel(`a = ${fmt(a, 1)}`, new THREE.Vector3(0, -h * 0.5 - 0.42, 0), '#1d4ed8');
        this.makeLabel(`b = ${fmt(b, 1)}`, new THREE.Vector3(w * 0.5 + 0.55, 0, 0), '#047857');
        this.makeLabel(`d = √(a²+b²) = ${fmt(diag, 2)}`, new THREE.Vector3(0, 0.35, 0.05), '#b45309');
        return {
          headline: `Đường chéo: d = √(${fmt(a, 1)}² + ${fmt(b, 1)}²) = ${fmt(diag, 2)}  |  S = ${fmt(a * b, 1)}`,
          detail: `Đường chéo chia hình chữ nhật thành 2 tam giác vuông bằng nhau → áp dụng Pythagore tìm ngay d!`,
        };
      }

      if (mode === 2) {
        // L-shape perimeter push-out proof: P(L-shape) === 2(A + B)
        const sc = 0.68;
        const W = a * sc;
        const H = b * sc;
        const cutW = W * 0.42;
        const cutH = H * 0.45;
        const x0 = -W * 0.5;
        const y0 = -H * 0.5;
        const lPts: Array<[number, number]> = [
          [x0, y0], [x0 + W, y0], [x0 + W, y0 + H - cutH],
          [x0 + W - cutW, y0 + H - cutH], [x0 + W - cutW, y0 + H], [x0, y0 + H],
        ];
        const sh = new THREE.Shape();
        lPts.forEach(([x, y], i) => (i === 0 ? sh.moveTo(x, y) : sh.lineTo(x, y)));
        sh.closePath();
        this.contentGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.24, side: THREE.DoubleSide })));
        // Fixed outer edges
        this.addCylinderRod(new THREE.Vector3(x0, y0, 0), new THREE.Vector3(x0 + W, y0, 0), 0.05, 0x2563eb);
        this.addCylinderRod(new THREE.Vector3(x0, y0, 0), new THREE.Vector3(x0, y0 + H, 0), 0.05, 0x2563eb);
        this.addCylinderRod(new THREE.Vector3(x0, y0 + H, 0), new THREE.Vector3(x0 + W - cutW, y0 + H, 0), 0.05, 0x2563eb);
        this.addCylinderRod(new THREE.Vector3(x0 + W, y0, 0), new THREE.Vector3(x0 + W, y0 + H - cutH, 0), 0.05, 0x2563eb);
        // Animated concave inner segments pushing out to bounding rectangle
        const yPush = y0 + H - cutH + unfold * cutH;
        const xPush = x0 + W - cutW + unfold * cutW;
        this.addCylinderRod(new THREE.Vector3(x0 + W - cutW, yPush, 0.04), new THREE.Vector3(x0 + W, yPush, 0.04), 0.068, 0xf59e0b);
        this.addCylinderRod(new THREE.Vector3(xPush, y0 + H - cutH, 0.04), new THREE.Vector3(xPush, y0 + H, 0.04), 0.068, 0x10b981);
        this.makeLabel(`A = ${fmt(a, 1)}`, new THREE.Vector3(0, y0 - 0.42, 0), '#1d4ed8');
        this.makeLabel(`B = ${fmt(b, 1)}`, new THREE.Vector3(x0 - 0.55, 0, 0), '#1d4ed8');
        this.makeLabel('Đẩy cạnh lõm ra ngoài!', new THREE.Vector3(x0 + W * 0.72, y0 + H + 0.45, 0), '#b45309');
        return {
          headline: `Chu vi hình chữ L (bị khuyết góc): P = 2·(${fmt(a, 1)} + ${fmt(b, 1)}) = ${fmt(2 * (a + b), 1)}`,
          detail: `Kéo thanh Đẩy cạnh lên 100%: hai đoạn lõm (vàng & xanh) đẩy khít ra biên ngoài thành đúng HCN A × B!`,
        };
      }

      if (mode === 3) {
        // Isoperimetric proof: Fixed P = 20 -> b = 10 - a -> max area at Square a = b = 5
        const halfP = 10;
        const aIso = Math.max(1, Math.min(9, p.a ?? 5));
        const bIso = halfP - aIso;
        const sc = 0.56;
        const w = aIso * sc;
        const h = bIso * sc;
        const isSq = Math.abs(aIso - bIso) < 0.05;
        const sh = new THREE.Shape();
        sh.moveTo(-w * 0.5, -h * 0.5); sh.lineTo(w * 0.5, -h * 0.5);
        sh.lineTo(w * 0.5, h * 0.5); sh.lineTo(-w * 0.5, h * 0.5); sh.closePath();
        this.contentGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: isSq ? 0x10b981 : 0x3b82f6, transparent: true, opacity: 0.32, side: THREE.DoubleSide })));
        const corners = [
          new THREE.Vector3(-w * 0.5, -h * 0.5, 0), new THREE.Vector3(w * 0.5, -h * 0.5, 0),
          new THREE.Vector3(w * 0.5, h * 0.5, 0), new THREE.Vector3(-w * 0.5, h * 0.5, 0),
        ];
        for (let i = 0; i < 4; i++) this.addCylinderRod(corners[i], corners[(i + 1) % 4], 0.055, isSq ? 0x059669 : 0x2563eb);
        this.makeLabel(`a = ${fmt(aIso, 1)}`, new THREE.Vector3(0, -h * 0.5 - 0.42, 0), '#1d4ed8');
        this.makeLabel(`b = ${fmt(bIso, 1)}`, new THREE.Vector3(w * 0.5 + 0.65, 0, 0), '#047857');
        this.makeLabel(`S = ${fmt(aIso * bIso, 2)} / 25`, new THREE.Vector3(0, 0, 0.05), isSq ? '#047857' : '#b45309');
        return {
          headline: `Đẳng chu P = 20 cố định: a = ${fmt(aIso, 1)}, b = ${fmt(bIso, 1)} → S = ${fmt(aIso * bIso, 2)} ≤ 25`,
          detail: `Trong mọi HCN có cùng chu vi P, diện tích đạt cực đại P²/16 = 25 khi và chỉ khi là Hình Vuông (a = b = 5)!`,
        };
      }

      // mode === 0: Unroll all 4 sides of Rectangle / Square into a straight perimeter wire
      const sc = 0.55;
      const w = a * sc;
      const h = b * sc;
      const cy = 1.05;
      const corners = [
        new THREE.Vector3(-w * 0.5, cy - h * 0.5, 0), new THREE.Vector3(w * 0.5, cy - h * 0.5, 0),
        new THREE.Vector3(w * 0.5, cy + h * 0.5, 0), new THREE.Vector3(-w * 0.5, cy + h * 0.5, 0),
      ];
      const sh = new THREE.Shape();
      sh.moveTo(corners[0].x, corners[0].y); sh.lineTo(corners[1].x, corners[1].y);
      sh.lineTo(corners[2].x, corners[2].y); sh.lineTo(corners[3].x, corners[3].y); sh.closePath();
      this.contentGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.16, side: THREE.DoubleSide })));
      this.addCylinderRod(corners[0], corners[1], 0.055, 0x2563eb);
      this.addCylinderRod(corners[2], corners[3], 0.055, 0x2563eb);
      this.addCylinderRod(corners[1], corners[2], 0.055, 0x10b981);
      this.addCylinderRod(corners[3], corners[0], 0.055, 0x10b981);
      corners.forEach((pt) => this.addPointSphere(pt, 0.1, 0xf59e0b));

      // Unrolled straight perimeter wire below: a + b + a + b
      const totalP = 2 * (a + b);
      const wireScale = Math.min(0.45, 8.2 / Math.max(4, totalP));
      const fullLen = totalP * wireScale * Math.max(0.15, unfold);
      const xStart = -fullLen * 0.5;
      const yWire = -1.65;
      const segs: Array<{ len: number; col: number; lbl: string }> = [
        { len: a, col: 0x2563eb, lbl: `a=${fmt(a, 1)}` },
        { len: b, col: 0x10b981, lbl: `b=${fmt(b, 1)}` },
        { len: a, col: 0x2563eb, lbl: `a=${fmt(a, 1)}` },
        { len: b, col: 0x10b981, lbl: `b=${fmt(b, 1)}` },
      ];
      let curX = xStart;
      segs.forEach((sg) => {
        const dx = sg.len * wireScale * Math.max(0.15, unfold);
        this.addCylinderRod(new THREE.Vector3(curX, yWire, 0.02), new THREE.Vector3(curX + dx, yWire, 0.02), 0.07, sg.col);
        this.addPointSphere(new THREE.Vector3(curX, yWire, 0.04), 0.09, 0xf59e0b);
        if (unfold > 0.45) {
          this.makeLabel(sg.lbl, new THREE.Vector3(curX + dx * 0.5, yWire - 0.42, 0), sg.col === 0x2563eb ? '#1d4ed8' : '#047857');
        }
        curX += dx;
      });
      this.addPointSphere(new THREE.Vector3(curX, yWire, 0.04), 0.09, 0xf59e0b);
      this.makeLabel(`Trải thẳng 4 cạnh: P = ${fmt(totalP, 1)}`, new THREE.Vector3(0, yWire + 0.42, 0), '#b45309');

      return {
        headline: `Chu vi P = a + b + a + b = 2·(${fmt(a, 1)} + ${fmt(b, 1)}) = ${fmt(totalP, 1)}  |  Nửa chu vi = ${fmt(a + b, 1)}`,
        detail: `Trải thẳng 4 cạnh thành 1 đoạn dây gồm 2 đoạn dài a (xanh dương) và 2 đoạn rộng b (xanh lá).`,
      };
    }

    if (variant === 'triangle_variants_lab') {
      const mode = Math.round(p.mode ?? 0);
      const a = Math.max(2, Math.min(7, p.a ?? 5));
      const b = Math.max(2, Math.min(7, p.b ?? 4));
      const cRaw = Math.max(2, Math.min(7, p.c ?? 6));
      const c = Math.max(Math.abs(a - b) + 0.5, Math.min(a + b - 0.5, cRaw));
      const semiP = (a + b + c) * 0.5;
      const area = Math.sqrt(Math.max(0.01, semiP * (semiP - a) * (semiP - b) * (semiP - c)));

      if (mode === 2) {
        // Equilateral triangle: P = 3a, h = a*sqrt(3)/2, S = a^2*sqrt(3)/4
        const side = a;
        const sc = 0.72;
        const L = side * sc;
        const H = (L * Math.sqrt(3)) / 2;
        const B = new THREE.Vector3(-L * 0.5, -H * 0.45, 0);
        const C = new THREE.Vector3(L * 0.5, -H * 0.45, 0);
        const A = new THREE.Vector3(0, H * 0.55, 0);
        const M = new THREE.Vector3(0, -H * 0.45, 0);
        this.pointLabels.add({A,B,C,M});
        const sh = new THREE.Shape();
        sh.moveTo(B.x, B.y); sh.lineTo(C.x, C.y); sh.lineTo(A.x, A.y); sh.closePath();
        this.contentGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.22, side: THREE.DoubleSide })));
        this.addCylinderRod(A, B, 0.055, 0x2563eb);
        this.addCylinderRod(B, C, 0.055, 0x2563eb);
        this.addCylinderRod(C, A, 0.055, 0x2563eb);
        this.addCylinderRod(A, M, 0.055, 0xf59e0b);
        [A, B, C, M].forEach((pt) => this.addPointSphere(pt, 0.11, 0x1e293b));
        const hVal = (side * Math.sqrt(3)) / 2;
        const sVal = (side * side * Math.sqrt(3)) / 4;
        this.makeLabel(`h = a√3/2 = ${fmt(hVal, 2)}`, new THREE.Vector3(0.95, 0.05, 0.05), '#b45309');
        this.makeLabel(`a = ${fmt(side, 1)}`, new THREE.Vector3(0, -H * 0.45 - 0.42, 0), '#1d4ed8');
        return {
          headline: `Tam giác đều cạnh a=${fmt(side, 1)}: P = ${fmt(3 * side, 1)}  |  h = ${fmt(hVal, 2)}  |  S = ${fmt(sVal, 2)}`,
          detail: `Đường cao chia tam giác đều thành 2 tam giác vuông có cạnh góc vuông a/2 → h = √(a² - a²/4) = a√3/2.`,
        };
      }

      // Compute 2D coordinates of triangle with base c on x-axis
      const sc = 0.65;
      const cosA = (b * b + c * c - a * a) / (2 * b * c);
      const sinA = Math.sqrt(Math.max(0.01, 1 - cosA * cosA));
      const A = new THREE.Vector3(-c * 0.5 * sc, -0.8, 0);
      const B = new THREE.Vector3(c * 0.5 * sc, -0.8, 0);
      const C = new THREE.Vector3(A.x + b * cosA * sc, A.y + b * sinA * sc, 0);

      if (mode === 1) {
        // Proof S = p * r via splitting into 3 triangles around Incenter I
        const rIn = area / semiP;
        const Ix = (a * A.x + b * B.x + c * C.x) / (a + b + c);
        const Iy = (a * A.y + b * B.y + c * C.y) / (a + b + c);
        const I = new THREE.Vector3(Ix, Iy, 0.04);
        this.pointLabels.add({A,B,C,I});
        const subTris: Array<[THREE.Vector3, THREE.Vector3, number]> = [
          [B, C, 0x3b82f6],
          [C, A, 0x10b981],
          [A, B, 0xf59e0b],
        ];
        subTris.forEach(([U, V, col]) => {
          const sh = new THREE.Shape();
          sh.moveTo(I.x, I.y); sh.lineTo(U.x, U.y); sh.lineTo(V.x, V.y); sh.closePath();
          this.contentGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, side: THREE.DoubleSide })));
          this.addCylinderRod(I, U, 0.03, 0x475569);
        });
        this.addCylinderRod(A, B, 0.055, 0x1e293b);
        this.addCylinderRod(B, C, 0.055, 0x1e293b);
        this.addCylinderRod(C, A, 0.055, 0x1e293b);
        const inRing = new THREE.Mesh(new THREE.TorusGeometry(rIn * sc, 0.045, 16, 64), this.mat(0xef4444, 0.95));
        inRing.position.copy(I);
        this.contentGroup.add(inRing);
        this.addPointSphere(I, 0.12, 0xef4444);
        this.makeLabel(`I (r=${fmt(rIn, 2)})`, I.clone().add(new THREE.Vector3(0, 0.35, 0.05)), '#dc2626');
        return {
          headline: `Chứng minh S = p·r = ${fmt(semiP, 2)}·${fmt(rIn, 2)} = ${fmt(area, 2)}`,
          detail: `Chia ΔABC thành 3 tam giác nhỏ ΔIBC + ΔICA + ΔIAB cùng chiều cao r → S = ½(a+b+c)r = p·r!`,
        };
      }

      if (mode === 3) {
        // Law of Sines: a / sin A = 2R on Circumcircle (O, R)
        const R = (a * b * c) / (4 * area);
        const Rsc = R * sc;
        // Circumcenter O of A, B, C
        const d = 2 * (A.x * (B.y - C.y) + B.x * (C.y - A.y) + C.x * (A.y - B.y));
        const ox = ((A.lengthSq() * (B.y - C.y) + B.lengthSq() * (C.y - A.y) + C.lengthSq() * (A.y - B.y)) / d);
        const oy = ((A.lengthSq() * (C.x - B.x) + B.lengthSq() * (A.x - C.x) + C.lengthSq() * (B.x - A.x)) / d);
        const O = new THREE.Vector3(ox, oy, 0);
        this.pointLabels.add({O});
        const cRing = new THREE.Mesh(new THREE.TorusGeometry(Rsc, 0.04, 16, 64), this.mat(0x10b981, 0.9));
        cRing.position.copy(O);
        this.contentGroup.add(cRing);
        this.addCylinderRod(A, B, 0.05, 0x2563eb);
        this.addCylinderRod(B, C, 0.06, 0xf59e0b);
        this.addCylinderRod(C, A, 0.05, 0x2563eb);
        this.addPointSphere(O, 0.11, 0x059669);
        this.addCylinderRod(O, B, 0.035, 0xef4444);
        this.makeLabel(`R = ${fmt(R, 2)}`, O.clone().add(new THREE.Vector3(0.35, 0.28, 0.05)), '#047857');
        return {
          headline: `Định lý Sin: a/sin A = b/sin B = c/sin C = 2R = ${fmt(2 * R, 2)}  |  S = abc/(4R) = ${fmt(area, 2)}`,
          detail: `Mọi tam giác nội tiếp (O, R) đều thỏa tỉ số cạnh / sin góc đối bằng đúng đường kính 2R!`,
        };
      }

      // mode === 0: Triangle perimeter unroll P = a + b + c
      const sh = new THREE.Shape();
      sh.moveTo(A.x, A.y); sh.lineTo(B.x, B.y); sh.lineTo(C.x, C.y); sh.closePath();
      this.contentGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.18, side: THREE.DoubleSide })));
      this.addCylinderRod(B, C, 0.055, 0x2563eb);
      this.addCylinderRod(C, A, 0.055, 0x10b981);
      this.addCylinderRod(A, B, 0.055, 0xf59e0b);
      [A, B, C].forEach((pt) => this.addPointSphere(pt, 0.11, 0x1e293b));
      // Unrolled 3-segment perimeter bar below
      const totalP = a + b + c;
      const wSc = Math.min(0.5, 8.2 / Math.max(4, totalP));
      const yW = -2.1;
      let cx = -totalP * wSc * 0.5;
      [
        { len: a, col: 0x2563eb, lb: `a=${fmt(a, 1)}` },
        { len: b, col: 0x10b981, lb: `b=${fmt(b, 1)}` },
        { len: c, col: 0xf59e0b, lb: `c=${fmt(c, 1)}` },
      ].forEach((sg) => {
        const dx = sg.len * wSc;
        this.addCylinderRod(new THREE.Vector3(cx, yW, 0.02), new THREE.Vector3(cx + dx, yW, 0.02), 0.07, sg.col);
        this.makeLabel(sg.lb, new THREE.Vector3(cx + dx * 0.5, yW - 0.4, 0), '#1e293b');
        cx += dx;
      });
      return {
        headline: `Chu vi tam giác: P = ${fmt(a, 1)} + ${fmt(b, 1)} + ${fmt(c, 1)} = ${fmt(totalP, 1)}  |  Nửa chu vi p = ${fmt(semiP, 2)}`,
        detail: `Trải thẳng 3 cạnh (xanh dương, xanh lá, vàng) thành 1 đoạn thẳng; đồng thời kiểm chứng BĐT tam giác a + b > c.`,
      };
    }

    if (variant === 'regular_polygon') {
      const n = Math.max(3, Math.round(p.sides ?? 3));
      const size = p.size ?? 3.2;
      const rot = ((p.rotDeg ?? 0) * Math.PI) / 180;
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < n; i++) {
        const ang = rot + (i * Math.PI * 2) / n;
        pts.push([size * Math.cos(ang), size * Math.sin(ang)]);
      }
      this.addExtrudedShape(pts, 0, 0x3b82f6, 0.32, -Math.PI / 2, 0.02);
      const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
      const verts3 = pts.map(([x, y]) => new THREE.Vector3(x, 0.04, -y));
      for (let i = 0; i < n; i++) {
        this.addCylinderRod(verts3[i], verts3[(i + 1) % n], 0.055, 0x1d4ed8);
      }
      verts3.forEach((v3, idx) => {
        this.addPointSphere(v3, 0.16, 0xf59e0b);
        const dir = v3.clone().setY(0).normalize();
        this.makeLabel(
          names[idx] || `V${idx + 1}`,
          v3.clone().addScaledVector(dir, 0.52).add(new THREE.Vector3(0, 0.12, 0))
        );
      });
      const area = 0.5 * n * size * size * Math.sin((2 * Math.PI) / n);
      return {
        headline: `Hình phẳng 2D (${n} cạnh): đúng ${n} đỉnh — ${n} cạnh`,
        detail: `Hình phẳng 2D không có chiều dày. Diện tích nội tiếp bán kính ${fmt(size)} ≈ ${fmt(area)} đvdt.`,
      };
    }

    if (variant === 'polyline') {
      const ab = p.ab ?? 4;
      const bc = p.bc ?? 6;
      const cd = p.cd ?? 5;
      const L = ab + bc + cd;
      const sc = 8.5 / Math.max(8, L * 0.72);
      const A = new THREE.Vector3(-4.2, -0.4, 0);
      const B = new THREE.Vector3(A.x + ab * sc * 0.8, 1.5, 0);
      const C = new THREE.Vector3(B.x + bc * sc * 0.8, -0.2, 0);
      const D = new THREE.Vector3(C.x + cd * sc * 0.8, 1.7, 0);
      this.pointLabels.add({A,B,C,D});
      this.addCylinderRod(A, B, 0.09, 0x3b82f6);
      this.addCylinderRod(B, C, 0.09, 0x10b981);
      this.addCylinderRod(C, D, 0.09, 0xf59e0b);
      [
        { pt: A, lb: 'A' },
        { pt: B, lb: 'B' },
        { pt: C, lb: 'C' },
        { pt: D, lb: 'D' },
      ].forEach((x) => {
        this.addPointSphere(x.pt, 0.16, 0xef4444);
        this.makeLabel(x.lb, x.pt.clone().add(new THREE.Vector3(0, 0.45, 0)));
      });
      this.makeLabel(`${ab} cm`, A.clone().add(B).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.35, 0)), '#1d4ed8');
      this.makeLabel(`${bc} cm`, B.clone().add(C).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.35, 0)), '#047857');
      this.makeLabel(`${cd} cm`, C.clone().add(D).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.35, 0)), '#b45309');
      return {
        headline: `L = AB + BC + CD = ${ab} + ${bc} + ${cd} = ${L} cm`,
        detail: `Đường gấp khúc 2D phẳng nối 4 điểm A, B, C, D.`,
      };
    }

    if (variant === 'rectangle_grid') {
      const a = Math.round(p.a ?? 7);
      const b = Math.round(p.b ?? 4);
      const cell = 0.78;
      const ox = -((a - 1) * cell) * 0.5;
      const oz = -((b - 1) * cell) * 0.5;
      for (let i = 0; i < a; i++) {
        for (let j = 0; j < b; j++) {
          const tile = new THREE.Mesh(
            new THREE.BoxGeometry(cell * 0.92, 0.03, cell * 0.92),
            this.mat((i + j) % 2 === 0 ? 0x3b82f6 : 0x60a5fa, 0.9)
          );
          tile.position.set(ox + i * cell, 0.02, oz + j * cell);
          this.contentGroup.add(tile);
        }
      }
      const hw = a * cell * 0.5 + 0.08;
      const hh = b * cell * 0.5 + 0.08;
      const corners = [
        new THREE.Vector3(-hw, 0.28, -hh),
        new THREE.Vector3(hw, 0.28, -hh),
        new THREE.Vector3(hw, 0.28, hh),
        new THREE.Vector3(-hw, 0.28, hh),
      ];
      for (let k = 0; k < 4; k++) {
        this.addCylinderRod(corners[k], corners[(k + 1) % 4], 0.06, 0xf59e0b);
      }
      this.makeLabel(`a = ${a} cm`, new THREE.Vector3(0, 0.6, -hh - 0.45), '#b45309');
      this.makeLabel(`b = ${b} cm`, new THREE.Vector3(-hw - 0.7, 0.6, 0), '#1d4ed8');
      return {
        headline: `P = (${a} + ${b}) × 2 = ${2 * (a + b)} cm   |   S = ${a} × ${b} = ${a * b} cm²`,
        detail: `Có đúng ${a * b} ô vuông đơn vị xếp thành ${b} hàng, mỗi hàng ${a} ô.`,
      };
    }

    if (variant === 'parallelogram_cut') {
      const a = p.a ?? 6;
      const h = p.h ?? 4;
      const shiftPct = (p.shift ?? 0) / 100;
      const skew = 2.0;
      const sc = 0.8;
      const aw = a * sc;
      const hh = h * sc;
      const sw = skew * sc;
      const ox = -(aw + sw) * 0.5;
      const oz = hh * 0.5;

      // Fixed blue right-trapezoid body
      this.addExtrudedShape(
        [
          [ox + sw, -oz],
          [ox + aw, -oz],
          [ox + aw + sw, oz],
          [ox + sw, oz],
        ],
        0.34,
        0x3b82f6,
        0.86,
        -Math.PI / 2,
        0.02
      );
      // Sliding yellow right-triangle piece (slides horizontally by +aw)
      const triMesh = this.addExtrudedShape(
        [
          [0, 0],
          [sw, 0],
          [sw, hh],
        ],
        0.36,
        0xf59e0b,
        0.9,
        -Math.PI / 2,
        0.03
      );
      triMesh.position.set(ox + shiftPct * aw, 0.03, oz);

      // Red altitude cut line h + crisp 90-degree square at bottom
      const cutX = ox + sw;
      this.addCylinderRod(new THREE.Vector3(cutX, 0.08, -oz), new THREE.Vector3(cutX, 0.08, oz), 0.045, 0xef4444);
      const sq = 0.28;
      this.contentGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(cutX, 0.09, oz - sq),
            new THREE.Vector3(cutX + sq, 0.09, oz - sq),
            new THREE.Vector3(cutX + sq, 0.09, oz),
          ]),
          new THREE.LineBasicMaterial({ color: 0xdc2626 })
        )
      );
      this.makeLabel(`a = ${a} cm`, new THREE.Vector3(ox + sw + aw * 0.5, 0.22, oz + 0.48), '#1d4ed8');
      this.makeLabel(`h = ${h} cm`, new THREE.Vector3(cutX - 0.65, 0.22, 0), '#dc2626');
      return {
        headline: `S = a × h = ${a} × ${h} = ${a * h} cm²`,
        detail:
          shiftPct > 0.9
            ? `Đã ghép khít thành Hình chữ nhật kích thước ${a} × ${h} = ${a * h} cm²!`
            : 'Kéo thanh trượt để tịnh tiến mảnh tam giác vuông vàng sang phải ghép thành Hình chữ nhật.',
      };
    }

    if (variant === 'rhombus_proof') {
      const d1 = p.d1 ?? 6;
      const d2 = p.d2 ?? 4;
      const t = (p.foldPct ?? 0) / 100;
      const sc = 0.72;
      const hx = d1 * sc * 0.5;
      const hz = d2 * sc * 0.5;

      // Mathigon Polypad exact rigid-body dissection:
      // Top 2 right triangles stay fixed (in 2D shape coords: y > 0 -> 3D z < 0)
      this.addExtrudedShape([[0, 0], [-hx, 0], [0, hz]], 0.32, 0x3b82f6, 0.86, -Math.PI / 2, 0.02);
      this.addExtrudedShape([[0, 0], [hx, 0], [0, hz]], 0.32, 0x10b981, 0.86, -Math.PI / 2, 0.02);

      // Bottom-left triangle slides purely by (+hx, -hz) into top-right empty corner!
      const bl = this.addExtrudedShape([[0, 0], [-hx, 0], [0, -hz]], 0.34, 0xf59e0b, 0.9, -Math.PI / 2, 0.03);
      bl.position.set(t * hx, 0.03, -t * hz);

      // Bottom-right triangle slides purely by (-hx, -hz) into top-left empty corner!
      const br = this.addExtrudedShape([[0, 0], [hx, 0], [0, -hz]], 0.34, 0xf97316, 0.9, -Math.PI / 2, 0.03);
      br.position.set(-t * hx, 0.03, -t * hz);

      // Perpendicular diagonals d1 (blue) and d2 (red) + center 90-degree square
      this.addCylinderRod(new THREE.Vector3(-hx, 0.07, 0), new THREE.Vector3(hx, 0.07, 0), 0.04, 0x1d4ed8);
      this.addCylinderRod(new THREE.Vector3(0, 0.07, -hz), new THREE.Vector3(0, 0.07, hz), 0.04, 0xef4444);
      const sq = Math.min(0.28, hx * 0.25, hz * 0.25);
      this.contentGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(sq, 0.09, 0),
            new THREE.Vector3(sq, 0.09, -sq),
            new THREE.Vector3(0, 0.09, -sq),
          ]),
          new THREE.LineBasicMaterial({ color: 0xdc2626 })
        )
      );

      this.makeLabel(`d₁ = ${d1}`, new THREE.Vector3(0, 0.22, 0.42), '#1d4ed8');
      this.makeLabel(`d₂/2 = ${fmt(d2 / 2)}`, new THREE.Vector3(hx + 0.72, 0.22, -hz * 0.5), '#dc2626');
      return {
        headline: `S = (${d1} × ${d2}) / 2 = ${fmt((d1 * d2) / 2)} cm²`,
        detail:
          t > 0.9
            ? `2 tam giác dưới tịnh tiến ghép khít thành Hình chữ nhật dài d₁ = ${d1}, rộng d₂/2 = ${fmt(d2 / 2)}!`
            : `Kéo thanh ghép để tịnh tiến 2 tam giác dưới lên lấp kín thành Hình chữ nhật d₁ × (d₂/2).`,
      };
    }

    if (variant === 'triangle_proof' || variant === 'triangle_area') {
      const a = p.a ?? 8;
      const h = p.h ?? 5;
      const off = p.apexOffset ?? 0;
      const flip = (p.flipCopy ?? 0) / 100;
      const sc = 0.62;
      const aw = a * sc;
      const hh = h * sc;
      const ox = off * sc;

      // Base triangle in 2D shape coords (maps via Rx(-PI/2) to XZ: (x, 0, -y))
      // Base BC at z = +hh/2, Apex A at (ox, -hh/2)
      const triPts: Array<[number, number]> = [
        [-aw * 0.5, -hh * 0.5],
        [aw * 0.5, -hh * 0.5],
        [ox, hh * 0.5],
      ];
      this.addExtrudedShape(triPts, 0.34, 0x3b82f6, 0.85, -Math.PI / 2, 0.02);

      // Pivot midpoint M of right side AC: x = (aw/2 + ox)/2, z = 0
      const mx = (aw * 0.5 + ox) * 0.5;
      if (flip > 0.01) {
        const pivot = new THREE.Group();
        pivot.position.set(mx, 0.03, 0);
        const shape = new THREE.Shape();
        triPts.forEach(([x, y], idx) => {
          if (idx === 0) shape.moveTo(x - mx, y);
          else shape.lineTo(x - mx, y);
        });
        shape.closePath();
        const copyMesh = new THREE.Mesh(
          new THREE.ShapeGeometry(shape),
          new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            transparent: true,
            opacity: 0.55 + 0.32 * flip,
            side: THREE.DoubleSide,
          })
        );
        copyMesh.rotation.x = -Math.PI / 2;
        const borderPts = triPts.map(([x, y]) => new THREE.Vector3(x - mx, y, 0.01));
        copyMesh.add(
          new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints(borderPts),
            new THREE.LineBasicMaterial({ color: 0x0f172a })
          )
        );
        pivot.add(copyMesh);
        pivot.rotation.y = -flip * Math.PI;
        this.contentGroup.add(pivot);

        // Visible hinge dot at midpoint M of side AC
        this.addPointSphere(new THREE.Vector3(mx, 0.09, 0), 0.11, 0xd97706);
      }

      // Dashed base extension if apex falls outside [B, C] (obtuse triangle)
      if (ox < -aw * 0.5 - 0.05 || ox > aw * 0.5 + 0.05) {
        const extStart = ox < -aw * 0.5 - 0.05 ? new THREE.Vector3(ox, 0.06, hh * 0.5) : new THREE.Vector3(aw * 0.5, 0.06, hh * 0.5);
        const extEnd = ox < -aw * 0.5 - 0.05 ? new THREE.Vector3(-aw * 0.5, 0.06, hh * 0.5) : new THREE.Vector3(ox, 0.06, hh * 0.5);
        const extGeo = new THREE.BufferGeometry().setFromPoints([extStart, extEnd]);
        const extLine = new THREE.Line(
          extGeo,
          new THREE.LineDashedMaterial({ color: 0x64748b, dashSize: 0.18, gapSize: 0.12 })
        );
        extLine.computeLineDistances();
        this.contentGroup.add(extLine);
      }

      // Highlighted base edge BC and altitude AH with crisp 90-deg square at H
      this.addCylinderRod(
        new THREE.Vector3(-aw * 0.5, 0.07, hh * 0.5),
        new THREE.Vector3(aw * 0.5, 0.07, hh * 0.5),
        0.045,
        0x1d4ed8
      );
      this.addCylinderRod(
        new THREE.Vector3(ox, 0.08, -hh * 0.5),
        new THREE.Vector3(ox, 0.08, hh * 0.5),
        0.045,
        0xef4444
      );
      const sq = Math.min(0.32, hh * 0.22);
      const sqDir = ox <= 0 ? 1 : -1;
      const sqLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(ox, 0.09, hh * 0.5 - sq),
          new THREE.Vector3(ox + sqDir * sq, 0.09, hh * 0.5 - sq),
          new THREE.Vector3(ox + sqDir * sq, 0.09, hh * 0.5),
        ]),
        new THREE.LineBasicMaterial({ color: 0xdc2626 })
      );
      this.contentGroup.add(sqLine);

      // Vertices & Labels
      this.addPointSphere(new THREE.Vector3(ox, 0.09, -hh * 0.5), 0.09, 0x1e293b);
      this.addPointSphere(new THREE.Vector3(-aw * 0.5, 0.09, hh * 0.5), 0.09, 0x1e293b);
      this.addPointSphere(new THREE.Vector3(aw * 0.5, 0.09, hh * 0.5), 0.09, 0x1e293b);
      this.addPointSphere(new THREE.Vector3(ox, 0.09, hh * 0.5), 0.08, 0xef4444);

      this.makeLabel('A', new THREE.Vector3(ox, 0.22, -hh * 0.5 - 0.36), '#0f172a');
      this.makeLabel('B', new THREE.Vector3(-aw * 0.5 - 0.32, 0.22, hh * 0.5 + 0.12), '#0f172a');
      this.makeLabel('C', new THREE.Vector3(aw * 0.5 + 0.32, 0.22, hh * 0.5 + 0.12), '#0f172a');
      this.makeLabel(`a = ${a} cm`, new THREE.Vector3(0, 0.22, hh * 0.5 + 0.48), '#1d4ed8');
      this.makeLabel(`h = ${h} cm`, new THREE.Vector3(ox + (ox <= 0 ? 0.85 : -0.85), 0.22, 0), '#dc2626');
      if (flip > 0.88) {
        this.makeLabel(`2S = a·h = ${fmt(a * h)}`, new THREE.Vector3(mx + 0.4, 0.24, -hh * 0.5 - 0.36), '#b45309');
      }

      return {
        headline: `S = (${a} × ${h}) / 2 = ${fmt((a * h) / 2)} cm²`,
        detail:
          flip > 0.9
            ? `Bản sao vàng xoay 180° quanh trung điểm M của AC ghép khít thành Hình bình hành đáy a = ${a}, cao h = ${h} (S_hbh = ${fmt(a * h)} cm²) ⇒ S_tam giác = ${fmt((a * h) / 2)} cm²!`
            : `Kéo thanh "Ghép nhân đôi (%)" (hoặc bấm Mô Phỏng Động) để xoay bản sao vàng 180° quanh trung điểm AC thành hình bình hành!`,
      };
    }

    if (variant === 'trapezoid_proof' || variant === 'trapezoid') {
      const a = p.a ?? 7;
      const b = p.b ?? 4;
      const h = p.h ?? 4;
      const flip = (p.flipCopy ?? 0) / 100;
      const sc = 0.6;
      const aw = a * sc;
      const bw = b * sc;
      const hh = h * sc;
      const pts: Array<[number, number]> = [
        [-aw * 0.5, -hh * 0.5],
        [aw * 0.5, -hh * 0.5],
        [bw * 0.5, hh * 0.5],
        [-bw * 0.5, hh * 0.5],
      ];
      this.addExtrudedShape(pts, 0.34, 0x10b981, 0.86, -Math.PI / 2, 0.02);
      const mx = (aw * 0.5 + bw * 0.5) * 0.5;
      if (flip > 0.01) {
        const pivot = new THREE.Group();
        pivot.position.set(mx, 0.03, 0);
        const shape = new THREE.Shape();
        pts.forEach(([x, y], idx) => {
          if (idx === 0) shape.moveTo(x - mx, y);
          else shape.lineTo(x - mx, y);
        });
        shape.closePath();
        const copyMesh = new THREE.Mesh(
          new THREE.ShapeGeometry(shape),
          new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            transparent: true,
            opacity: 0.55 + 0.32 * flip,
            side: THREE.DoubleSide,
          })
        );
        copyMesh.rotation.x = -Math.PI / 2;
        const borderPts = pts.map(([x, y]) => new THREE.Vector3(x - mx, y, 0.01));
        copyMesh.add(
          new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints(borderPts),
            new THREE.LineBasicMaterial({ color: 0x0f172a })
          )
        );
        pivot.add(copyMesh);
        pivot.rotation.y = -flip * Math.PI;
        this.contentGroup.add(pivot);
        this.addPointSphere(new THREE.Vector3(mx, 0.09, 0), 0.11, 0xd97706);
      }
      this.addCylinderRod(
        new THREE.Vector3(-(aw + bw) * 0.25, 0.08, 0),
        new THREE.Vector3((aw + bw) * 0.25, 0.08, 0),
        0.045,
        0x3b82f6
      );
      this.makeLabel(`Đáy lớn a=${a}`, new THREE.Vector3(0, 0.22, hh * 0.5 + 0.45), '#047857');
      this.makeLabel(`Đáy nhỏ b=${b}`, new THREE.Vector3(0, 0.22, -hh * 0.5 - 0.45), '#047857');
      return {
        headline: `S = (${a} + ${b}) × ${h} / 2 = ${fmt(((a + b) * h) / 2)} cm²`,
        detail:
          flip > 0.9
            ? `Hai hình thang xoay 180° quanh trung điểm cạnh bên ghép thành Hình bình hành đáy (${a} + ${b}) = ${a + b}, cao ${h}!`
            : `Đường trung bình xanh = (${a} + ${b})/2 = ${fmt((a + b) / 2)} cm.`,
      };
    }

    if (variant === 'triangle_angles') {
      let angA = p.angleA ?? 65;
      let angB = p.angleB ?? 55;
      if (angA + angB > 165) angB = 165 - angA;
      const angC = 180 - angA - angB;
      const tear = (p.tearPct ?? 0) / 100;
      const rA = (angA * Math.PI) / 180;
      const rB = (angB * Math.PI) / 180;
      const rC = (angC * Math.PI) / 180;
      const bc = 5.4;
      const ab = Math.min(6.2, (bc * Math.sin(rC)) / Math.max(0.2, Math.sin(rA)));
      const B: [number, number] = [-bc * 0.5, -1.8];
      const C: [number, number] = [bc * 0.5, -1.8];
      const A: [number, number] = [B[0] + ab * Math.cos(rB), B[1] + ab * Math.sin(rB)];

      this.addExtrudedShape([B, C, A], 0.24, 0x3b82f6, 0.55);
      this.addArrow3D(new THREE.Vector3(C[0], 0.35, -C[1]), new THREE.Vector3(C[0] + 2.2, 0.35, -C[1]), 0xf97316);

      // Angle sector wedge helper in XZ (explicit lineTo vertices so Three.js fills 100% solid pie sector!)
      const makeAngleWedge = (
        cx: number,
        cz: number,
        startAngle: number,
        sweep: number,
        col: number,
        rotY = 0
      ) => {
        const rad = 0.95;
        const sh = new THREE.Shape();
        sh.moveTo(0, 0);
        const segs = 16;
        for (let k = 0; k <= segs; k++) {
          const ang = startAngle + (sweep * k) / segs;
          sh.lineTo(rad * Math.cos(ang), rad * Math.sin(ang));
        }
        sh.closePath();
        const m = new THREE.Mesh(
          new THREE.ShapeGeometry(sh),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
        );
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = rotY;
        m.position.set(cx, 0.06, cz);
        this.contentGroup.add(m);
      };

      // Dashed horizontal parallel line xy // BC passing through apex A (straight angle 180°)
      const parGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(A[0] - 2.4, 0.07, -A[1]),
        new THREE.Vector3(A[0] + 2.4, 0.07, -A[1]),
      ]);
      const parLine = new THREE.Line(
        parGeo,
        new THREE.LineDashedMaterial({ color: 0x475569, dashSize: 0.18, gapSize: 0.12 })
      );
      parLine.computeLineDistances();
      this.contentGroup.add(parLine);

      // Corner A wedge (fixed at A): occupies [dirAB, dirAB + rA] = [dirAB, dirAC]
      const dirAB = Math.atan2(B[1] - A[1], B[0] - A[0]);
      makeAngleWedge(A[0], -A[1], dirAB, rA, 0x3b82f6, 0);

      // Corner B wedge (green): starts at [0, rB], rotates 180° (alternate interior angle!) -> [-PI, dirAB]
      const bx = B[0] + tear * (A[0] - B[0]);
      const bz = -B[1] + tear * (-A[1] - -B[1]);
      makeAngleWedge(bx, bz, 0, rB, 0x10b981, tear * Math.PI);

      // Corner C wedge (amber): starts at [PI - rC, PI], rotates 180° (alternate interior angle!) -> [dirAC, 0]
      const cxPos = C[0] + tear * (A[0] - C[0]);
      const czPos = -C[1] + tear * (-A[1] - -C[1]);
      makeAngleWedge(cxPos, czPos, Math.PI - rC, rC, 0xf59e0b, -tear * Math.PI);

      this.makeLabel(`A (${fmt(angA)}°)`, new THREE.Vector3(A[0], 0.8, -A[1] - 0.5), '#1d4ed8');
      this.makeLabel(`B (${fmt(angB)}°)`, new THREE.Vector3(B[0], 0.7, -B[1] + 0.45), '#047857');
      this.makeLabel(`C (${fmt(angC)}°) | Ngoài: ${fmt(angA + angB)}°`, new THREE.Vector3(C[0] + 0.5, 0.7, -C[1] + 0.45), '#b45309');
      return {
        headline: `∠A + ∠B + ∠C = ${fmt(angA)}° + ${fmt(angB)}° + ${fmt(angC)}° = 180°`,
        detail: tear > 0.8 ? `3 góc A, B, C chụm tại A tạo đúng nửa đường tròn 180°!` : `Góc ngoài tại C = ∠A + ∠B = ${fmt(angA + angB)}°.`,
      };
    }

    if (variant === 'euler_line') {
      const sx = p.shiftA ?? 1.4;
      const ha = p.heightA ?? 4.5;
      const A: [number, number] = [sx, ha * 0.5];
      const B: [number, number] = [-3.0, -ha * 0.45];
      const C: [number, number] = [3.0, -ha * 0.45];
      this.addExtrudedShape([B, C, A], 0.24, 0x3b82f6, 0.22, -Math.PI / 2, 0.02);

      // Exact side lengths & area
      const aLen = Math.hypot(B[0] - C[0], B[1] - C[1]);
      const bLen = Math.hypot(C[0] - A[0], C[1] - A[1]);
      const cLen = Math.hypot(A[0] - B[0], A[1] - B[1]);
      const perim = aLen + bLen + cLen;
      const semi = perim * 0.5;
      const area =
        0.5 * Math.abs(A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));

      // Centroid G
      const Gx = (A[0] + B[0] + C[0]) / 3;
      const Gy = (A[1] + B[1] + C[1]) / 3;

      // Circumcenter O & exact radius R
      const D = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
      const Ox =
        ((A[0] ** 2 + A[1] ** 2) * (B[1] - C[1]) +
          (B[0] ** 2 + B[1] ** 2) * (C[1] - A[1]) +
          (C[0] ** 2 + C[1] ** 2) * (A[1] - B[1])) /
        D;
      const Oy =
        ((A[0] ** 2 + A[1] ** 2) * (C[0] - B[0]) +
          (B[0] ** 2 + B[1] ** 2) * (A[0] - C[0]) +
          (C[0] ** 2 + C[1] ** 2) * (B[0] - A[0])) /
        D;
      const R = Math.hypot(A[0] - Ox, A[1] - Oy);

      // Orthocenter H & 9-point center N
      const Hx = A[0] + B[0] + C[0] - 2 * Ox;
      const Hy = A[1] + B[1] + C[1] - 2 * Oy;
      const Nx = (Ox + Hx) * 0.5;
      const Ny = (Oy + Hy) * 0.5;

      // Exact Incenter I & inradius r
      const Ix = (aLen * A[0] + bLen * B[0] + cLen * C[0]) / perim;
      const Iy = (aLen * A[1] + bLen * B[1] + cLen * C[1]) / perim;
      const rIn = area / semi;

      // Exact foot D of internal angle bisector AD on BC (DB / DC = AB / AC = cLen / bLen)
      const Dx = (bLen * B[0] + cLen * C[0]) / (bLen + cLen);
      const Dy = (bLen * B[1] + cLen * C[1]) / (bLen + cLen);

      // Helper to draw a crisp 2D circle in XZ plane
      const drawCircleXZ = (cx: number, cy: number, rad: number, color: number, dashed = false) => {
        const pts: THREE.Vector3[] = [];
        const segs = 72;
        for (let k = 0; k <= segs; k++) {
          const th = (k / segs) * Math.PI * 2;
          pts.push(new THREE.Vector3(cx + rad * Math.cos(th), 0.05, -(cy + rad * Math.sin(th))));
        }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = dashed
          ? new THREE.LineDashedMaterial({ color, dashSize: 0.16, gapSize: 0.1 })
          : new THREE.LineBasicMaterial({ color });
        const line = new THREE.Line(geo, mat);
        if (dashed) line.computeLineDistances();
        this.contentGroup.add(line);
      };

      // 1. Circumcircle (O, R) in blue
      drawCircleXZ(Ox, Oy, R, 0x2563eb, false);
      // 2. Incircle (I, r) in emerald (tangent to all 3 sides!)
      drawCircleXZ(Ix, Iy, rIn, 0x059669, false);
      // 3. 9-Point Circle (N, R/2) in dashed purple
      drawCircleXZ(Nx, Ny, R * 0.5, 0x7c3aed, true);

      // 4. Internal Angle Bisector AD (passing strictly through Incenter I!)
      const pA = new THREE.Vector3(A[0], 0.07, -A[1]);
      const pB = new THREE.Vector3(B[0], 0.07, -B[1]);
      const pC = new THREE.Vector3(C[0], 0.07, -C[1]);
      const pD = new THREE.Vector3(Dx, 0.07, -Dy);
      this.addCylinderRod(pA, pD, 0.032, 0x9333ea);
      this.addPointSphere(pD, 0.08, 0x9333ea);

      // 5. Euler Line O - G - N - H
      const pO = new THREE.Vector3(Ox, 0.09, -Oy);
      const pG = new THREE.Vector3(Gx, 0.09, -Gy);
      const pH = new THREE.Vector3(Hx, 0.09, -Hy);
      const pI = new THREE.Vector3(Ix, 0.09, -Iy);
      this.pointLabels.add({A:pA,B:pB,C:pC,D:pD,O:pO,G:pG,H:pH,I:pI});
      this.addCylinderRod(pO, pH, 0.04, 0xf59e0b);

      this.addPointSphere(pO, 0.11, 0x2563eb);
      this.addPointSphere(pG, 0.1, 0x10b981);
      this.addPointSphere(pH, 0.11, 0xef4444);
      this.addPointSphere(pI, 0.11, 0x9333ea);

      this.makeLabel('A', pA.clone().add(new THREE.Vector3(0, 0.2, -0.35)), '#0f172a');
      this.makeLabel('B', pB.clone().add(new THREE.Vector3(-0.35, 0.2, 0.25)), '#0f172a');
      this.makeLabel('C', pC.clone().add(new THREE.Vector3(0.35, 0.2, 0.25)), '#0f172a');
      this.makeLabel('D', pD.clone().add(new THREE.Vector3(0, 0.2, 0.35)), '#7e22ce');
      this.makeLabel('O', pO.clone().add(new THREE.Vector3(-0.32, 0.24, 0)), '#1d4ed8');
      this.makeLabel('I', pI.clone().add(new THREE.Vector3(0.32, 0.24, 0)), '#7e22ce');
      this.makeLabel('G', pG.clone().add(new THREE.Vector3(-0.3, 0.24, 0.25)), '#047857');
      this.makeLabel('H', pH.clone().add(new THREE.Vector3(0.3, 0.24, -0.25)), '#dc2626');

      const dDB = Math.hypot(Dx - B[0], Dy - B[1]);
      const dDC = Math.hypot(Dx - C[0], Dy - C[1]);
      const dOI = Math.hypot(Ox - Ix, Oy - Iy);
      const dOH = Math.hypot(Hx - Ox, Hy - Oy);
      const dOG = Math.hypot(Gx - Ox, Gy - Oy);
      return {
        headline: `OH = 3·OG (${fmt(dOH)} = 3×${fmt(dOG)})   |   R = ${fmt(R)}, r = ${fmt(rIn)}, OI = ${fmt(dOI)}`,
        detail: `Đường Euler O-G-H (vàng), đường tròn ngoại tiếp (O, R) xanh dương, nội tiếp (I, r) xanh lá, 9 điểm (N, R/2) tím, phân giác AD có DB/DC = ${fmt(dDB / dDC)}.`,
      };
    }

    if (variant === 'thales') {
      const k = p.ratio ?? 0.5;
      const baseBC = p.baseBC ?? 8;
      const bw = baseBC * 0.7;
      const A: [number, number] = [0, 2.5];
      const B: [number, number] = [-bw * 0.5, -2.0];
      const C: [number, number] = [bw * 0.5, -2.0];
      const M: [number, number] = [A[0] + k * (B[0] - A[0]), A[1] + k * (B[1] - A[1])];
      const N: [number, number] = [A[0] + k * (C[0] - A[0]), A[1] + k * (C[1] - A[1])];

      this.addExtrudedShape([B, C, A], 0.22, 0x3b82f6, 0.45);
      this.addExtrudedShape([M, N, A], 0.34, 0x10b981, 0.9);
      this.addCylinderRod(new THREE.Vector3(M[0], 0.42, -M[1]), new THREE.Vector3(N[0], 0.42, -N[1]), 0.07, 0xf59e0b);
      this.makeLabel(`MN = ${fmt(k * baseBC)}`, new THREE.Vector3(0, 0.75, -M[1]), '#b45309');
      this.makeLabel(`BC = ${baseBC}`, new THREE.Vector3(0, 0.6, -B[1] + 0.45), '#1d4ed8');
      return {
        headline: `MN // BC => AM/AB = MN/BC = ${fmt(k)}   |   S_AMN / S_ABC = ${fmt(k * k)}`,
        detail: `Với đáy BC = ${baseBC}, đoạn song song MN = ${fmt(k * baseBC)}.`,
      };
    }

    // triangle_heron
    const a = p.a ?? 5;
    const b = p.b ?? 6;
    const c = p.c ?? 7;
    if (a + b <= c || a + c <= b || b + c <= a) {
      this.addCylinderRod(new THREE.Vector3(-3, 0.25, 0), new THREE.Vector3(-3 + a * 0.6, 0.25, 0), 0.1, 0xef4444);
      this.addCylinderRod(new THREE.Vector3(-3, 0.25, 0.8), new THREE.Vector3(-3 + b * 0.6, 0.25, 0.8), 0.1, 0x3b82f6);
      this.addCylinderRod(new THREE.Vector3(-3, 0.25, 1.6), new THREE.Vector3(-3 + c * 0.6, 0.25, 1.6), 0.1, 0x10b981);
      return {
        headline: `Không lập được tam giác (${fmt(a)}, ${fmt(b)}, ${fmt(c)})`,
        detail: `Vi phạm Bất đẳng thức Tam giác: một cạnh >= tổng hai cạnh còn lại!`,
      };
    }
    const semi = (a + b + c) * 0.5;
    const area = Math.sqrt(semi * (semi - a) * (semi - b) * (semi - c));
    const R = (a * b * c) / (4 * area);
    const sc = 4.6 / Math.max(a, b, c);
    const ax = (b * b + a * a - c * c) / (2 * a);
    const ay = Math.sqrt(Math.max(0, b * b - ax * ax));
    const cxOff = a * 0.5;
    const cyOff = ay * 0.35;
    const C2: [number, number] = [-cxOff * sc, -cyOff * sc];
    const B2: [number, number] = [(a - cxOff) * sc, -cyOff * sc];
    const A2: [number, number] = [(ax - cxOff) * sc, (ay - cyOff) * sc];
    this.addExtrudedShape([C2, B2, A2], 0.34, 0x3b82f6, 0.86);

    const D = 2 * (C2[0] * (B2[1] - A2[1]) + B2[0] * (A2[1] - C2[1]) + A2[0] * (C2[1] - B2[1]));
    if (Math.abs(D) > 1e-4) {
      const ux =
        ((C2[0] ** 2 + C2[1] ** 2) * (B2[1] - A2[1]) +
          (B2[0] ** 2 + B2[1] ** 2) * (A2[1] - C2[1]) +
          (A2[0] ** 2 + A2[1] ** 2) * (C2[1] - B2[1])) /
        D;
      const uy =
        ((C2[0] ** 2 + C2[1] ** 2) * (A2[0] - B2[0]) +
          (B2[0] ** 2 + B2[1] ** 2) * (C2[0] - A2[0]) +
          (A2[0] ** 2 + A2[1] ** 2) * (B2[0] - C2[0])) /
        D;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R * sc, 0.045, 10, 56), this.mat(0xf59e0b));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(ux, 0.25, -uy);
      this.contentGroup.add(ring);
    }

    return {
      headline: `p = ${fmt(semi)}   |   S_Heron = ${fmt(area)}   |   R_ngoại tiếp = ${fmt(R)}`,
      detail: `Tam giác hợp lệ 3 cạnh (${fmt(a)}; ${fmt(b)}; ${fmt(c)}).`,
    };
  }

  // -------------------- 5. IDENTITY 3D (ALL 7 IDENTITIES + EXTENDED 3-VAR) --------------------
  private buildIdentity3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    const a = p.a ?? 4;
    const b = p.b ?? 2;

    if (variant === 'square_abc') {
      const c = p.c ?? 1.5;
      const expGap = ((p.explode ?? 25) > 3 ? ((p.explode ?? 25) / 100) * 0.36 : (p.explode ?? 0) * 0.25) + 0.05;
      const total = Math.max(1, a + b + c);
      const sc = 4.9 / total;
      const lens = [a * sc, b * sc, c * sc];
      const names = ['a', 'b', 'c'];
      const vals = [a, b, c];
      const span = lens[0] + lens[1] + lens[2] + 2 * expGap;
      const ox = -span * 0.5;
      const oz = -span * 0.5;
      const pairColor = (i: number, j: number): number => {
        if (i === j) return i === 0 ? 0x3b82f6 : i === 1 ? 0x10b981 : 0xf59e0b;
        const pair = [i, j].sort().join('');
        if (pair === '01') return 0x8b5cf6; // ab
        if (pair === '12') return 0x06b6d4; // bc
        return 0xf43f5e; // ca
      };
      let zCur = oz;
      for (let r = 0; r < 3; r++) {
        let xCur = ox;
        for (let col = 0; col < 3; col++) {
          const w = lens[col];
          const d = lens[r];
          const cx = xCur + w * 0.5;
          const cz = zCur + d * 0.5;
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, 0.04, d),
            this.mat(pairColor(r, col), r === col ? 0.94 : 0.86)
          );
          mesh.position.set(cx, 0.03, cz);
          this.contentGroup.add(mesh);
          const areaVal = vals[r] * vals[col];
          const term =
            r === col
              ? `${names[r]}²=${fmt(areaVal)}`
              : `${names[Math.min(r, col)]}${names[Math.max(r, col)]}=${fmt(areaVal)}`;
          this.makeLabel(term, new THREE.Vector3(cx, 0.34, cz), '#ffffff', 'rgba(15,23,42,0.82)', 0.72);
          xCur += w + expGap;
        }
        zCur += lens[r] + expGap;
      }
      const sumSq = (a + b + c) ** 2;
      const diagSq = a * a + b * b + c * c;
      const cross = a * b + b * c + c * a;
      return {
        headline: `(${fmt(a)} + ${fmt(b)} + ${fmt(c)})² = ${fmt(a * a)} + ${fmt(b * b)} + ${fmt(c * c)} + 2(${fmt(a * b)} + ${fmt(b * c)} + ${fmt(c * a)}) = ${fmt(sumSq)}`,
        detail: `9 mảnh ghép 3×3 tạo thành hình vuông cạnh ${fmt(a + b + c)}: tổng 3 ô vuông chéo = ${fmt(diagSq)}, cộng 3 cặp HCN đối xứng 2(ab+bc+ca) = ${fmt(2 * cross)}.`,
      };
    }

    if (variant === 'lagrange_sq_abc') {
      const c = p.c ?? 1.5;
      const dAB = Math.abs(a - b);
      const dBC = Math.abs(b - c);
      const dCA = Math.abs(c - a);
      const maxD = Math.max(1.2, dAB, dBC, dCA);
      const sc = 2.0 / maxD;
      const items = [
        { label: '(a - b)²', diff: a - b, sq: dAB * dAB, col: 0x3b82f6, x: -2.45 },
        { label: '(b - c)²', diff: b - c, sq: dBC * dBC, col: 0x10b981, x: 0 },
        { label: '(c - a)²', diff: c - a, sq: dCA * dCA, col: 0xf59e0b, x: 2.45 },
      ];
      for (const it of items) {
        const s = Math.max(0.24, Math.abs(it.diff) * sc);
        const sqMesh = new THREE.Mesh(
          new THREE.BoxGeometry(s, 0.05, s),
          this.mat(it.col, Math.abs(it.diff) < 0.05 ? 0.3 : 0.92)
        );
        sqMesh.position.set(it.x, 0.03, 0);
        this.contentGroup.add(sqMesh);
        this.makeLabel(
          `${it.label} = ${fmt(it.sq)}`,
          new THREE.Vector3(it.x, 0.36, -s * 0.5 - 0.42),
          '#ffffff',
          'rgba(15,23,42,0.85)',
          0.78
        );
      }
      const lhs = a * a + b * b + c * c - a * b - b * c - c * a;
      const rhs = 0.5 * (dAB * dAB + dBC * dBC + dCA * dCA);
      const isEq = dAB < 0.05 && dBC < 0.05;
      return {
        headline: `a²+b²+c² - (ab+bc+ca) = ${fmt(lhs)} = ½[${fmt(dAB * dAB)} + ${fmt(dBC * dBC)} + ${fmt(dCA * dCA)}] = ${fmt(rhs)} ≥ 0`,
        detail: isEq
          ? `Cả 3 hình vuông sai phân đều co về 0 khi a = b = c = ${fmt(a)}: dấu bằng đạt tuyệt đối!`
          : `Mỗi hình vuông (a-b)², (b-c)², (c-a)² luôn không âm ⇒ tổng chia đôi luôn ≥ 0.`,
        specialState: isEq
          ? { kind: 'equality', badge: 'DẤU BẰNG: a = b = c', message: `Khi a = b = c = ${fmt(a)}, biểu thức bằng đúng 0!` }
          : undefined,
      };
    }

    if (variant === 'four_ab_frame') {
      const mode = Math.round(p.mode ?? 0); // 0: (a+b)^2 - (a-b)^2 = 4ab, 1: (a+b)^2 + (a-b)^2 = 2(a^2+b^2)
      const expGap = ((p.explode ?? 20) > 3 ? ((p.explode ?? 20) / 100) * 0.32 : (p.explode ?? 0) * 0.22) + 0.03;
      const big = Math.max(a, b);
      const small = Math.min(a, b);

      if (mode === 1) {
        const sc = 2.6 / Math.max(2, a + b);
        const sSum = (a + b) * sc;
        const sDiff = Math.max(0.18, Math.abs(a - b) * sc);
        const mSum = new THREE.Mesh(new THREE.BoxGeometry(sSum, 0.05, sSum), this.mat(0x3b82f6, 0.88));
        mSum.position.set(-1.75, 0.03, 0);
        this.contentGroup.add(mSum);
        this.makeLabel(`(a+b)²=${fmt((a + b) ** 2)}`, new THREE.Vector3(-1.75, 0.35, 0), '#ffffff', 'rgba(29,78,216,0.88)', 0.82);

        const mDiff = new THREE.Mesh(new THREE.BoxGeometry(sDiff, 0.05, sDiff), this.mat(0xf59e0b, 0.92));
        mDiff.position.set(1.75, 0.03, 0);
        this.contentGroup.add(mDiff);
        this.makeLabel(`(a-b)²=${fmt((a - b) ** 2)}`, new THREE.Vector3(1.75, 0.35, -sDiff * 0.5 - 0.35), '#ffffff', 'rgba(180,83,9,0.88)', 0.82);

        const totalVal = (a + b) ** 2 + (a - b) ** 2;
        return {
          headline: `(${fmt(a)}+${fmt(b)})² + (${fmt(a)}-${fmt(b)})² = ${fmt((a + b) ** 2)} + ${fmt((a - b) ** 2)} = 2(${fmt(a * a)} + ${fmt(b * b)}) = ${fmt(totalVal)}`,
          detail: `Khi cộng hai khai triển, cặp +2ab và -2ab triệt tiêu nhau hoàn toàn, còn đúng 2(a² + b²).`,
        };
      }

      const sc = 4.5 / Math.max(2, big + small);
      const sa = big * sc;
      const sb = small * sc;
      const side = sa + sb;
      const half = side * 0.5;
      const rects = [
        { x: -half + sa * 0.5 - expGap * 0.4, z: -half + sb * 0.5 - expGap * 0.4, w: sa, d: sb, col: 0x3b82f6 },
        { x: half - sb * 0.5 + expGap * 0.4, z: -half + sa * 0.5 - expGap * 0.4, w: sb, d: sa, col: 0x10b981 },
        { x: half - sa * 0.5 + expGap * 0.4, z: half - sb * 0.5 + expGap * 0.4, w: sa, d: sb, col: 0x8b5cf6 },
        { x: -half + sb * 0.5 - expGap * 0.4, z: half - sa * 0.5 + expGap * 0.4, w: sb, d: sa, col: 0x06b6d4 },
      ];
      for (const rc of rects) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(rc.w, 0.045, rc.d), this.mat(rc.col, 0.9));
        m.position.set(rc.x, 0.03, rc.z);
        this.contentGroup.add(m);
        this.makeLabel(`ab=${fmt(a * b)}`, new THREE.Vector3(rc.x, 0.34, rc.z), '#ffffff', 'rgba(15,23,42,0.8)', 0.72);
      }
      const holeSide = Math.abs(sa - sb);
      if (holeSide > 0.08) {
        const hole = new THREE.Mesh(new THREE.BoxGeometry(holeSide, 0.055, holeSide), this.mat(0xf59e0b, 0.92));
        hole.position.set(0, 0.035, 0);
        this.contentGroup.add(hole);
        this.makeLabel(`(a-b)²=${fmt((a - b) ** 2)}`, new THREE.Vector3(0, 0.38, 0), '#ffffff', 'rgba(180,83,9,0.9)', 0.76);
      }
      const isEq = Math.abs(a - b) < 0.05;
      return {
        headline: `(${fmt(a)}+${fmt(b)})² - (${fmt(a)}-${fmt(b)})² = ${fmt((a + b) ** 2)} - ${fmt((a - b) ** 2)} = 4·${fmt(a * b)} = ${fmt(4 * a * b)}`,
        detail: isEq
          ? `Khi a = b = ${fmt(a)}, lõi vàng (a-b)² = 0 nên (a+b)² = 4ab (dấu bằng của BĐT (a+b)² ≥ 4ab)!`
          : `4 HCN ab xếp chong chóng ôm trọn hình vuông lõi (a-b)² bên trong hình vuông lớn (a+b)², chứng minh (a+b)² = 4ab + (a-b)² ≥ 4ab.`,
        specialState: isEq
          ? { kind: 'equality', badge: 'DẤU BẰNG: a = b', message: `(a+b)² = 4ab = ${fmt(4 * a * b)} khi a = b!` }
          : undefined,
      };
    }

    if (variant === 'a3_plus_b3') {
      const rawExp = p.explode ?? 45;
      const exp = rawExp > 3 ? (rawExp / 100) * 1.15 : rawExp;
      const sc = 3.6 / Math.max(2, a + b);
      const sa = a * sc;
      const sb = b * sc;

      // Left visual: Cube a^3 + Cube b^3 stacked along height = (a + b)
      const cubeA = new THREE.Mesh(new THREE.BoxGeometry(sa, sa, sa), this.mat(0x3b82f6, 0.9));
      cubeA.position.set(-1.55 - exp * 0.25, sa * 0.5, 0);
      this.contentGroup.add(cubeA);
      this.makeLabel(`a³ = ${fmt(a ** 3)}`, new THREE.Vector3(-1.55 - exp * 0.25, sa + 0.38, 0), '#1d4ed8');

      const cubeB = new THREE.Mesh(new THREE.BoxGeometry(sb, sb, sb), this.mat(0xf59e0b, 0.92));
      cubeB.position.set(-1.55 - exp * 0.25 + (sa - sb) * 0.5, sa + sb * 0.5 + exp * 0.4, (sa - sb) * 0.5);
      this.contentGroup.add(cubeB);
      this.makeLabel(`b³ = ${fmt(b ** 3)}`, cubeB.position.clone().add(new THREE.Vector3(0, sb * 0.5 + 0.35, 0)), '#b45309');

      // Right visual: Factored prism of height (a + b) with cross-section (a² - ab + b²)
      const hTotal = sa + sb;
      const rx = 1.65 + exp * 0.3;
      const slabMain = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.25, sa - sb), hTotal, sa),
        this.mat(0x10b981, 0.88)
      );
      slabMain.position.set(rx - sb * 0.5, hTotal * 0.5, 0);
      this.contentGroup.add(slabMain);

      const slabWing = new THREE.Mesh(new THREE.BoxGeometry(sb, hTotal, sb), this.mat(0x8b5cf6, 0.88));
      slabWing.position.set(rx + (sa - sb) * 0.5 + 0.04, hTotal * 0.5, (sa - sb) * 0.5);
      this.contentGroup.add(slabWing);
      this.makeLabel(
        `(a+b)(a²-ab+b²)`,
        new THREE.Vector3(rx, hTotal + 0.45, 0),
        '#047857'
      );

      const factorQuad = a * a - a * b + b * b;
      const sumCubes = a ** 3 + b ** 3;
      return {
        headline: `${fmt(a)}³ + ${fmt(b)}³ = (${fmt(a)} + ${fmt(b)})(${fmt(a * a)} - ${fmt(a * b)} + ${fmt(b * b)}) = ${fmt(a + b)} × ${fmt(factorQuad)} = ${fmt(sumCubes)}`,
        detail: `Tổng 2 khối lập phương a³ + b³ (trái) có thể tích bằng đúng khối lăng trụ cao (a+b) đáy (a² - ab + b²) (phải), cũng bằng (a+b)³ - 3ab(a+b).`,
      };
    }

    if (variant === 'gauss_3cubes') {
      const c = p.c ?? 1;
      const mode = Math.round(p.mode ?? 0); // 0: a^3+b^3+c^3-3abc, 1: (a+b+c)^3
      const vals = [a, b, c];
      const maxAbs = Math.max(1.5, Math.abs(a), Math.abs(b), Math.abs(c));
      const sc = 2.0 / maxAbs;
      const cols = [0x3b82f6, 0x10b981, 0xf59e0b];
      const names = ['a', 'b', 'c'];

      vals.forEach((v, idx) => {
        const s = Math.max(0.26, Math.abs(v) * sc);
        const x = (idx - 1) * 2.2;
        const y = v >= 0 ? s * 0.5 : -s * 0.5;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), this.mat(cols[idx], v >= 0 ? 0.9 : 0.6));
        mesh.position.set(x, y, 0);
        this.contentGroup.add(mesh);
        this.makeLabel(
          `${names[idx]}³=${fmt(v ** 3)}`,
          new THREE.Vector3(x, v >= 0 ? s + 0.35 : -s - 0.35, 0),
          '#ffffff',
          'rgba(15,23,42,0.85)',
          0.76
        );
      });

      const sum3 = a ** 3 + b ** 3 + c ** 3;
      const threeAbc = 3 * a * b * c;
      const hBar = Math.min(3.4, Math.max(0.2, Math.abs(threeAbc) / Math.max(1, maxAbs ** 3) * 2.2));
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, hBar, 1.1), this.mat(0x8b5cf6, 0.85));
      bar.position.set(0, threeAbc >= 0 ? hBar * 0.5 : -hBar * 0.5, -2.1);
      this.contentGroup.add(bar);
      this.makeLabel(`3abc=${fmt(threeAbc)}`, new THREE.Vector3(0, threeAbc >= 0 ? hBar + 0.35 : -hBar - 0.35, -2.1), '#6d28d9');

      if (mode === 1) {
        const lhs = (a + b + c) ** 3;
        const extra = 3 * (a + b) * (b + c) * (c + a);
        return {
          headline: `(${fmt(a)}+${fmt(b)}+${fmt(c)})³ = ${fmt(sum3)} + 3(${fmt(a + b)})(${fmt(b + c)})(${fmt(c + a)}) = ${fmt(lhs)}`,
          detail: `Tổng 3 lập phương a³+b³+c³ = ${fmt(sum3)}, phần bù 3(a+b)(b+c)(c+a) = ${fmt(extra)}, tổng đúng bằng (a+b+c)³ = ${fmt(lhs)}.`,
        };
      }

      const diff = sum3 - threeAbc;
      const sumLin = a + b + c;
      const qTerm = a * a + b * b + c * c - a * b - b * c - c * a;
      const isZero = Math.abs(sumLin) < 0.05 || (Math.abs(a - b) < 0.05 && Math.abs(b - c) < 0.05);
      return {
        headline: `a³+b³+c³ - 3abc = ${fmt(diff)} = (${fmt(sumLin)})·(${fmt(qTerm)})`,
        detail: isZero
          ? `Điều kiện dấu bằng thỏa mãn (${Math.abs(sumLin) < 0.05 ? 'a + b + c = 0' : 'a = b = c'}) ⇒ a³ + b³ + c³ = 3abc = ${fmt(threeAbc)}!`
          : `Thử kéo sao cho a + b + c = 0 hoặc a = b = c để thấy a³ + b³ + c³ bằng đúng 3abc.`,
        specialState: isZero
          ? { kind: 'equality', badge: 'a³ + b³ + c³ = 3abc', message: `Đẳng thức đạt tại ${Math.abs(sumLin) < 0.05 ? 'a + b + c = 0' : 'a = b = c'}!` }
          : undefined,
      };
    }

    if (variant === 'diff_square_ab') {
      const expGap = ((p.explode ?? 0) > 3 ? (p.explode / 100) * 0.45 : (p.explode ?? 0) * 0.3) + 0.04;
      const sc = 4.6 / Math.max(2, a);
      const sa = a * sc;
      const sb = Math.min(sa - 0.5, b * sc);
      const sr = sa - sb;
      const ox = -sa * 0.5;
      const oz = -sa * 0.5;

      const core = new THREE.Mesh(new THREE.BoxGeometry(sr, 0.04, sr), this.mat(0x3b82f6, 0.94));
      core.position.set(ox + sr * 0.5, 0.03, oz + sr * 0.5);
      this.contentGroup.add(core);
      this.makeLabel(`(a-b)²=${fmt((a - b) ** 2)}`, core.position.clone().add(new THREE.Vector3(0, 0.35, 0)), '#1d4ed8');

      const s1 = new THREE.Mesh(new THREE.BoxGeometry(sb, 0.03, sr), this.mat(0xef4444, 0.42));
      s1.position.set(ox + sr + sb * 0.5 + expGap, 0.02, oz + sr * 0.5);
      this.contentGroup.add(s1);

      const s2 = new THREE.Mesh(new THREE.BoxGeometry(sr, 0.03, sb), this.mat(0xef4444, 0.42));
      s2.position.set(ox + sr * 0.5, 0.02, oz + sr + sb * 0.5 + expGap);
      this.contentGroup.add(s2);

      const corner = new THREE.Mesh(new THREE.BoxGeometry(sb, 0.05, sb), this.mat(0xf59e0b, 0.92));
      corner.position.set(ox + sr + sb * 0.5 + expGap, 0.035, oz + sr + sb * 0.5 + expGap);
      this.contentGroup.add(corner);
      this.makeLabel(`+b²=${fmt(b * b)}`, corner.position.clone().add(new THREE.Vector3(0, 0.35, 0)), '#b45309');

      return {
        headline: `(${a} - ${b})² = ${fmt(a * a)} - 2·${fmt(a * b)} + ${fmt(b * b)} = ${fmt((a - b) ** 2)}`,
        detail: `Ô góc vàng b² nằm ở giao của 2 dải đỏ nên bị trừ 2 lần -> phải cộng bù +b²!`,
      };
    }

    if (variant === 'a2_minus_b2') {
      const t = (p.slidePct ?? p.morph ?? 0) / 100;
      const sc = 4.4 / Math.max(2, a);
      const sa = a * sc;
      const sb = Math.min(sa - 0.5, b * sc);
      const sr = sa - sb;
      const ox = -sa * 0.5;
      const oz = -sa * 0.5;

      // Top blue strip (a * (a - b))
      const topStrip = new THREE.Mesh(new THREE.BoxGeometry(sa, 0.04, sr), this.mat(0x3b82f6, 0.92));
      topStrip.position.set(ox + sa * 0.5, 0.03, oz + sr * 0.5);
      this.contentGroup.add(topStrip);

      // Ghost removed b x b corner
      const ghost = new THREE.Mesh(new THREE.BoxGeometry(sb, 0.02, sb), this.mat(0xef4444, 0.25));
      ghost.position.set(ox + sr + sb * 0.5, 0.015, oz + sr + sb * 0.5);
      this.contentGroup.add(ghost);

      // Amber strip (sr x sb) rotates -90° around Y and slides to right end of topStrip
      const startPos = new THREE.Vector3(ox + sr * 0.5, 0.03, oz + sr + sb * 0.5 + 0.05);
      const endPos = new THREE.Vector3(ox + sa + sb * 0.5 + 0.05, 0.03, oz + sr * 0.5);
      const curPos = startPos.clone().lerp(endPos, t);
      const amberStrip = new THREE.Mesh(new THREE.BoxGeometry(sr, 0.04, sb), this.mat(0xf59e0b, 0.92));
      amberStrip.position.copy(curPos);
      amberStrip.rotation.y = t * (Math.PI / 2);
      this.contentGroup.add(amberStrip);

      this.makeLabel(`a² - b² = ${fmt(a * a - b * b)}`, new THREE.Vector3(0, 0.35, oz - 0.55), '#1d4ed8');
      this.makeLabel(`a - b = ${fmt(a - b)}`, new THREE.Vector3(ox - 0.72, 0.25, oz + sr * 0.5), '#1d4ed8');
      if (t > 0.85) {
        this.makeLabel(`a + b = ${fmt(a + b)}`, new THREE.Vector3(ox + (sa + sb) * 0.5, 0.25, oz + sr + 0.45), '#b45309');
      } else {
        this.makeLabel(`b² (bỏ đi)`, ghost.position.clone().add(new THREE.Vector3(0, 0.22, 0)), '#dc2626');
      }
      return {
        headline: `${a}² - ${b}² = (${a} - ${b})(${a} + ${b}) = ${fmt(a - b)} × ${fmt(a + b)} = ${fmt(a * a - b * b)}`,
        detail: t > 0.9 ? `Đã ghép thành hình chữ nhật dài (${a}+${b}) = ${a + b}, rộng (${a}-${b}) = ${a - b}!` : `Kéo thanh trượt để xoay dải vàng ghép nối đuôi thành hình chữ nhật.`,
      };
    }

    if (variant === 'a3_minus_b3') {
      const rawExp = p.explode ?? 0.7;
      const exp = rawExp > 3 ? (rawExp / 100) * 1.4 : rawExp;
      const sc = 3.8 / Math.max(2, a);
      const sa = a * sc;
      const sb = Math.min(sa - 0.4, b * sc);
      const sd = sa - sb;

      // 3 slabs sharing thickness sd = (a - b)
      // 1) a x a x (a-b) blue
      const slab1 = new THREE.Mesh(new THREE.BoxGeometry(sa, sd, sa), this.mat(0x3b82f6, 0.9));
      slab1.position.set(0, sd * 0.5, 0);
      this.contentGroup.add(slab1);

      // 2) a x b x (a-b) green
      const slab2 = new THREE.Mesh(new THREE.BoxGeometry(sd, sb, sa), this.mat(0x10b981, 0.9));
      slab2.position.set(sa * 0.5 - sd * 0.5 + exp * 0.75, sd + sb * 0.5 + exp * 0.45, 0);
      this.contentGroup.add(slab2);

      // 3) b x b x (a-b) amber
      const slab3 = new THREE.Mesh(new THREE.BoxGeometry(sb, sb, sd), this.mat(0xf59e0b, 0.9));
      slab3.position.set(-sa * 0.5 + sb * 0.5 - exp * 0.45, sd + sb * 0.5 + exp * 0.75, sa * 0.5 - sd * 0.5 + exp * 0.45);
      this.contentGroup.add(slab3);

      // Ghost removed b^3
      const ghost = new THREE.Mesh(new THREE.BoxGeometry(sb, sb, sb), this.mat(0xef4444, 0.2));
      ghost.position.set(-sa * 0.5 + sb * 0.5, sd + sb * 0.5, -sa * 0.5 + sb * 0.5);
      this.contentGroup.add(ghost);

      this.makeLabel(`(a-b)·a²`, slab1.position.clone().add(new THREE.Vector3(0, 0.5, sa * 0.55)), '#1d4ed8');
      this.makeLabel(`(a-b)·ab`, slab2.position.clone().add(new THREE.Vector3(0.5, 0.5, 0)), '#047857');
      this.makeLabel(`(a-b)·b²`, slab3.position.clone().add(new THREE.Vector3(-0.4, 0.6, 0.4)), '#b45309');

      return {
        headline: `${a}³ - ${b}³ = (${a} - ${b})(${fmt(a * a)} + ${fmt(a * b)} + ${fmt(b * b)}) = ${fmt(a ** 3 - b ** 3)}`,
        detail: `3 khối màu xanh dương, xanh lá, vàng đều có bề dày chung bằng (a - b) = ${fmt(a - b)}!`,
      };
    }

    if (variant === 'cube_diff_ab') {
      const rawExp = p.explode ?? 0.6;
      const exp = rawExp > 3 ? (rawExp / 100) * 1.4 : rawExp;
      const sc = 3.8 / Math.max(2, a);
      const sa = a * sc;
      const sb = Math.min(sa - 0.55, b * sc);
      const sr = sa - sb;
      const xs = [
        { len: sr, center: -sb * 0.5, isCore: true },
        { len: sb, center: sr * 0.5, isCore: false },
      ];
      for (const px of xs) {
        for (const py of xs) {
          for (const pz of xs) {
            const countB = (px.isCore ? 0 : 1) + (py.isCore ? 0 : 1) + (pz.isCore ? 0 : 1);
            // 0: (a-b)^3 blue core; 1: 3 slabs removed (rose); 2: 3 bars added back (emerald); 3: corner b^3 removed (amber)
            const colors = [0x3b82f6, 0xef4444, 0x10b981, 0xf59e0b];
            const ops = [0.94, 0.36, 0.78, 0.88];
            const mesh = new THREE.Mesh(
              new THREE.BoxGeometry(px.len, py.len, pz.len),
              this.mat(colors[countB], ops[countB])
            );
            const dirX = px.isCore ? -1 : 1;
            const dirY = py.isCore ? -1 : 1;
            const dirZ = pz.isCore ? -1 : 1;
            mesh.position.set(
              px.center + dirX * exp * 0.55,
              py.center + sa * 0.55 + dirY * exp * 0.55,
              pz.center + dirZ * exp * 0.55
            );
            this.contentGroup.add(mesh);
          }
        }
      }
      const res = Math.pow(a - b, 3);
      return {
        headline: `(${a} - ${b})³ = ${fmt(a ** 3)} - 3·${fmt(a * a * b)} + 3·${fmt(a * b * b)} - ${fmt(b ** 3)} = ${fmt(res)}`,
        detail: `Nguyên lý Bù-Trừ 3D trên lập phương cạnh a: lõi xanh (a-b)³ = a³ − 3 tấm đỏ (a²b) + 3 thanh xanh lá (ab²) − góc vàng (b³).`,
      };
    }

    if (variant === 'cube_ab') {
      const rawExp = p.explode ?? 0.6;
      const exp = rawExp > 3 ? (rawExp / 100) * 1.4 : rawExp;
      const total = a + b;
      const sc = 3.8 / Math.max(1, total);
      const sa = a * sc;
      const sb = b * sc;
      const xs = [
        { len: sa, center: -sb * 0.5, isA: true },
        { len: sb, center: sa * 0.5, isA: false },
      ];
      for (const px of xs) {
        for (const py of xs) {
          for (const pz of xs) {
            const countB = (px.isA ? 0 : 1) + (py.isA ? 0 : 1) + (pz.isA ? 0 : 1);
            const colors = [0x3b82f6, 0x10b981, 0x8b5cf6, 0xf59e0b];
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(px.len, py.len, pz.len), this.mat(colors[countB], 0.88));
            const dirX = px.isA ? -1 : 1;
            const dirY = py.isA ? -1 : 1;
            const dirZ = pz.isA ? -1 : 1;
            mesh.position.set(
              px.center + dirX * exp * 0.5,
              py.center + (sa + sb) * 0.55 + dirY * exp * 0.5,
              pz.center + dirZ * exp * 0.5
            );
            this.contentGroup.add(mesh);
          }
        }
      }
      const res = Math.pow(a + b, 3);
      return {
        headline: `(${a} + ${b})³ = ${fmt(a ** 3)} + 3·${fmt(a * a * b)} + 3·${fmt(a * b * b)} + ${fmt(b ** 3)} = ${fmt(res)}`,
        detail: `8 khối màu 3D: 1 khối a³ (xanh dương) + 3 khối a²b (lá) + 3 khối ab² (tím) + 1 khối b³ (vàng).`,
      };
    }

    const expGap = ((p.explode ?? 0) > 3 ? (p.explode / 100) * 0.45 : (p.explode ?? 0) * 0.3) + 0.06;
    const sc = 4.6 / (a + b);
    const sa = a * sc;
    const sb = b * sc;
    const ox = -(sa + sb) * 0.5;
    const oz = -(sa + sb) * 0.5;
    const pieces = [
      { x: ox + sa * 0.5, z: oz + sa * 0.5, w: sa, d: sa, col: 0x3b82f6, lb: `a²=${fmt(a * a)}` },
      { x: ox + sa + sb * 0.5 + expGap, z: oz + sa * 0.5, w: sb, d: sa, col: 0x8b5cf6, lb: `ab=${fmt(a * b)}` },
      { x: ox + sa * 0.5, z: oz + sa + sb * 0.5 + expGap, w: sa, d: sb, col: 0x8b5cf6, lb: `ab=${fmt(a * b)}` },
      { x: ox + sa + sb * 0.5 + expGap, z: oz + sa + sb * 0.5 + expGap, w: sb, d: sb, col: 0xf59e0b, lb: `b²=${fmt(b * b)}` },
    ];
    for (const pc of pieces) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(pc.w, 0.04, pc.d), this.mat(pc.col, 0.92));
      m.position.set(pc.x, 0.03, pc.z);
      this.contentGroup.add(m);
      this.makeLabel(pc.lb, new THREE.Vector3(pc.x, 0.35, pc.z));
    }
    return {
      headline: `(${a} + ${b})² = ${fmt(a * a)} + 2·${fmt(a * b)} + ${fmt(b * b)} = ${fmt((a + b) ** 2)}`,
      detail: `4 mảnh ghép diện tích tạo thành hình vuông cạnh ${a + b}.`,
    };
  }

  // -------------------- 6. PYTHAGORAS & TRIG RIGHT 3D --------------------
  private buildPythagoras3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    const a = p.a ?? 3;
    const b = p.b ?? 4;
    const c = Math.hypot(a, b);

    if (variant === 'box_diag_3d') {
      const h = p.c ?? p.h ?? 2.5;
      const sc = 3.8 / Math.max(a, b, h, 2);
      const sx = a * sc;
      const sy = h * sc;
      const sz = b * sc;
      const boxGeo = new THREE.BoxGeometry(sx, sy, sz);
      const boxMesh = new THREE.Mesh(boxGeo, this.mat(0x3b82f6, 0.16));
      boxMesh.position.set(0, sy * 0.5, 0);
      this.contentGroup.add(boxMesh);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(boxGeo),
        new THREE.LineBasicMaterial({ color: 0x3b82f6 })
      );
      edges.position.set(0, sy * 0.5, 0);
      this.contentGroup.add(edges);

      const A = new THREE.Vector3(-sx * 0.5, 0, sz * 0.5);
      const B = new THREE.Vector3(sx * 0.5, 0, sz * 0.5);
      const C = new THREE.Vector3(sx * 0.5, 0, -sz * 0.5);
      const C1 = new THREE.Vector3(sx * 0.5, sy, -sz * 0.5);
      this.pointLabels.add({A,B,C,C1});

      this.addCylinderRod(A, B, 0.055, 0x3b82f6);
      this.addCylinderRod(B, C, 0.055, 0x06b6d4);
      this.addCylinderRod(A, C, 0.065, 0x10b981);
      this.addCylinderRod(C, C1, 0.06, 0x8b5cf6);
      this.addCylinderRod(A, C1, 0.08, 0xf59e0b);
      [A, C, C1].forEach((pt) => this.addPointSphere(pt, 0.12, 0xf59e0b));

      const baseDiag = Math.hypot(a, b);
      const spaceDiag = Math.sqrt(a * a + b * b + h * h);
      this.makeLabel(`d_đáy = √(${fmt(a)}²+${fmt(b)}²) = ${fmt(baseDiag)}`, A.clone().lerp(C, 0.5).add(new THREE.Vector3(0, 0.28, 0)), '#047857');
      this.makeLabel(`d_3D = ${fmt(spaceDiag)}`, A.clone().lerp(C1, 0.5).add(new THREE.Vector3(-0.35, 0.35, 0)), '#b45309');
      this.makeLabel(`c = ${fmt(h)}`, C.clone().lerp(C1, 0.5).add(new THREE.Vector3(0.45, 0, 0)), '#6d28d9');

      return {
        headline: `d² = ${fmt(a)}² + ${fmt(b)}² + ${fmt(h)}² = ${fmt(a * a + b * b + h * h)}  ⇒  d = ${fmt(spaceDiag, 3)}`,
        detail: `Pythagore 2 bước trong không gian: d_đáy² = a² + b² = ${fmt(a * a + b * b)} (xanh lá), rồi d² = d_đáy² + c² (vàng).`,
      };
    }

    if (variant === 'trig_right') {
      const sc = 4.5 / Math.max(a, b);
      const ap = a * sc;
      const bp = b * sc;
      const ox = -ap * 0.4;
      const oy = 0.2;
      const C = new THREE.Vector3(ox, oy, 0);
      const B = new THREE.Vector3(ox + ap, oy, 0);
      const A = new THREE.Vector3(ox, oy + bp, 0);

      this.addCylinderRod(C, B, 0.08, 0x3b82f6);
      this.addCylinderRod(C, A, 0.08, 0x10b981);
      this.addCylinderRod(A, B, 0.08, 0xf59e0b);

      const tProj = (bp * bp) / (ap * ap + bp * bp);
      const H = A.clone().lerp(B, tProj);
      this.pointLabels.add({A,B,C,H});
      this.addCylinderRod(C, H, 0.07, 0xef4444);
      this.addPointSphere(H, 0.12, 0xef4444);

      const hVal = (a * b) / c;
      const sinB = b / c;
      const cosB = a / c;
      this.makeLabel(`h = ${fmt(hVal)}`, C.clone().add(H).multiplyScalar(0.5), '#dc2626');
      this.makeLabel(`sin(B)=${fmt(sinB, 3)}`, B.clone().add(new THREE.Vector3(0.4, 0.4, 0)), '#1d4ed8');
      return {
        headline: `h = ab/c = ${fmt(hVal)}   |   sin(B) = ${fmt(sinB, 3)}, cos(B) = ${fmt(cosB, 3)}`,
        detail: `Cạnh huyền c = ${fmt(c)}, tan(B) = b/a = ${fmt(b / a, 3)}.`,
      };
    }

    const mode = Math.round(p.proofMode ?? 0);
    if (mode === 1 || mode === 2) {
      const sc = 4.6 / (a + b);
      const ap = a * sc;
      const bp = b * sc;
      const side = ap + bp;
      const h = side * 0.5;

      // Crisp outer frame (a+b) x (a+b)
      this.addExtrudedShape(
        [[-h, -h], [h, -h], [h, h], [-h, h]],
        0.04,
        0xe2e8f0,
        0.45,
        -Math.PI / 2,
        0.01
      );

      if (mode === 1) {
        // 4 congruent right triangles (legs ap, bp) placed in the 4 corners leaving exact tilted square c^2
        const tris: Array<Array<[number, number]>> = [
          [[-h, -h], [-h + ap, -h], [-h, -h + bp]],
          [[h, -h], [h, -h + ap], [h - bp, -h]],
          [[h, h], [h - ap, h], [h, h - bp]],
          [[-h, h], [-h, h - ap], [-h + bp, h]],
        ];
        tris.forEach((pts) => this.addExtrudedShape(pts, 0.04, 0x10b981, 0.88, -Math.PI / 2, 0.03));
        // Exact center tilted square c^2
        this.addExtrudedShape(
          [[-h + ap, -h], [h, -h + ap], [h - ap, h], [-h, h - ap]],
          0.04,
          0xf59e0b,
          0.75,
          -Math.PI / 2,
          0.03
        );
        this.makeLabel(`c² = ${fmt(c * c)}`, new THREE.Vector3(0, 0.25, 0), '#b45309');
        return {
          headline: `Khung (${a}+${b})² = 4 Tam giác + c² (${fmt(c * c)})`,
          detail: `Chuyển sang Chế độ 2 để dồn 4 tam giác vào 2 góc thành 2 HCN a×b, để lộ lỗ trống a² + b²!`,
        };
      }

      // mode === 2: Exact tiling of (a+b) x (a+b):
      // Top-left: a x a (blue), Top-right: b x a (2 green triangles),
      // Bottom-left: a x b (2 green triangles), Bottom-right: b x b (amber)
      this.addExtrudedShape(
        [[-h, h - ap], [-h + ap, h - ap], [-h + ap, h], [-h, h]],
        0.04,
        0x3b82f6,
        0.78,
        -Math.PI / 2,
        0.03
      );
      this.addExtrudedShape(
        [[-h + ap, -h], [h, -h], [h, -h + bp], [-h + ap, -h + bp]],
        0.04,
        0xf59e0b,
        0.78,
        -Math.PI / 2,
        0.03
      );
      // 2 green right triangles in top-right (b x a)
      this.addExtrudedShape([[-h + ap, h - ap], [h, h - ap], [h, h]], 0.04, 0x10b981, 0.88, -Math.PI / 2, 0.03);
      this.addExtrudedShape([[-h + ap, h - ap], [h, h], [-h + ap, h]], 0.04, 0x059669, 0.88, -Math.PI / 2, 0.03);
      // 2 green right triangles in bottom-left (a x b)
      this.addExtrudedShape([[-h, -h], [-h + ap, -h], [-h + ap, -h + bp]], 0.04, 0x10b981, 0.88, -Math.PI / 2, 0.03);
      this.addExtrudedShape([[-h, -h], [-h + ap, -h + bp], [-h, -h + bp]], 0.04, 0x059669, 0.88, -Math.PI / 2, 0.03);

      this.makeLabel(`a² = ${fmt(a * a)}`, new THREE.Vector3(-h + ap * 0.5, 0.25, -h + ap * 0.5), '#1d4ed8');
      this.makeLabel(`b² = ${fmt(b * b)}`, new THREE.Vector3(h - bp * 0.5, 0.25, h - bp * 0.5), '#b45309');

      return {
        headline: `Cùng 4 tam giác ấy -> Lỗ trống = a² (${fmt(a * a)}) + b² (${fmt(b * b)}) = c² (${fmt(c * c)})`,
        detail: `Chứng minh hoàn chỉnh: c² = a² + b²!`,
      };
    }

    // mode === 0: Classic 3 outward squares glued strictly to all 3 sides of the right triangle!
    // Work cleanly in 2D shape coordinates (x, y) where addExtrudedShape maps (x, y) -> (x, 0, -y):
    // Right-angle vertex C = (ox, oy), B = (ox + ap, oy), A = (ox, oy + bp)
    const sc = 3.2 / Math.max(a, b, 3);
    const ap = a * sc;
    const bp = b * sc;
    const ox = -ap * 0.35;
    const oy = -bp * 0.25;

    // 1. Right triangle ABC
    this.addExtrudedShape(
      [[ox, oy], [ox + ap, oy], [ox, oy + bp]],
      0.04,
      0x94a3b8,
      0.72,
      -Math.PI / 2,
      0.03
    );
    // Crisp 90-degree square at C = (ox, oy) -> 3D XZ (ox, -oy)
    const rSq = Math.min(0.28, ap * 0.22, bp * 0.22);
    this.contentGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(ox + rSq, 0.08, -oy),
          new THREE.Vector3(ox + rSq, 0.08, -(oy + rSq)),
          new THREE.Vector3(ox, 0.08, -(oy + rSq)),
        ]),
        new THREE.LineBasicMaterial({ color: 0xdc2626 })
      )
    );

    // 2. Square a^2 attached outwardly below leg CB: [ox, oy] -> [ox + ap, oy] -> [ox + ap, oy - ap] -> [ox, oy - ap]
    this.addExtrudedShape(
      [[ox, oy], [ox + ap, oy], [ox + ap, oy - ap], [ox, oy - ap]],
      0.04,
      0x3b82f6,
      0.86,
      -Math.PI / 2,
      0.03
    );
    this.makeLabel(`a² = ${fmt(a * a)}`, new THREE.Vector3(ox + ap * 0.5, 0.25, -(oy - ap * 0.5)), '#1d4ed8');

    // 3. Square b^2 attached outwardly left of leg CA: [ox, oy] -> [ox, oy + bp] -> [ox - bp, oy + bp] -> [ox - bp, oy]
    this.addExtrudedShape(
      [[ox, oy], [ox, oy + bp], [ox - bp, oy + bp], [ox - bp, oy]],
      0.04,
      0x10b981,
      0.86,
      -Math.PI / 2,
      0.03
    );
    this.makeLabel(`b² = ${fmt(b * b)}`, new THREE.Vector3(ox - bp * 0.5, 0.25, -(oy + bp * 0.5)), '#047857');

    // 4. Square c^2 attached outwardly to hypotenuse BA: from A(ox, oy+bp) to B(ox+ap, oy)
    // Outward normal vector in 2D shape coords = (+bp, +ap)
    const A2: [number, number] = [ox, oy + bp];
    const B2: [number, number] = [ox + ap, oy];
    const B3: [number, number] = [B2[0] + bp, B2[1] + ap];
    const A3: [number, number] = [A2[0] + bp, A2[1] + ap];
    this.addExtrudedShape([A2, B2, B3, A3], 0.04, 0xf59e0b, 0.86, -Math.PI / 2, 0.03);
    const cMidX = (A2[0] + B2[0] + B3[0] + A3[0]) * 0.25;
    const cMidY = (A2[1] + B2[1] + B3[1] + A3[1]) * 0.25;
    this.makeLabel(`c² = ${fmt(c * c)}`, new THREE.Vector3(cMidX, 0.25, -cMidY), '#b45309');

    return {
      headline: `a² + b² = ${fmt(a * a)} + ${fmt(b * b)} = ${fmt(c * c)} = c²`,
      detail: `Ba hình vuông dựng khít lên 3 cạnh tam giác vuông (cạnh huyền c = √${fmt(c * c)} = ${fmt(c)}).`,
    };
  }

  // -------------------- 7. CIRCLE, ARCHIMEDES PROOF, SQUEEZE, PTOLEMY, VENN, IMO GEOMETRY --------------------
  private buildCircle3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    if (variant === 'circle_perimeter_lab') {
      const mode = Math.round(p.mode ?? 0);
      const R = Math.max(1.0, Math.min(2.8, p.r ?? 2.1));
      const nSides = Math.max(3, Math.min(36, Math.round(p.n ?? 8)));

      if (mode === 1) {
        // Semicircle perimeter: P = pi*r + 2r
        const shape = new THREE.Shape();
        shape.absarc(0, -0.4, R, 0, Math.PI, false);
        shape.closePath();
        this.contentGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.24, side: THREE.DoubleSide })));
        const arcPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 48; i++) {
          const th = (Math.PI * i) / 48;
          arcPts.push(new THREE.Vector3(R * Math.cos(th), -0.4 + R * Math.sin(th), 0.03));
        }
        this.addTubeCurve(arcPts, 0.06, 0x2563eb);
        // Bold red diameter closing edge (+2r!)
        this.addCylinderRod(new THREE.Vector3(-R, -0.4, 0.04), new THREE.Vector3(R, -0.4, 0.04), 0.068, 0xef4444);
        this.addPointSphere(new THREE.Vector3(0, -0.4, 0.05), 0.1, 0x1e293b);
        const arcLen = Math.PI * R;
        const perim = arcLen + 2 * R;
        this.makeLabel(`Cung nửa tròn = πr = ${fmt(arcLen, 2)}`, new THREE.Vector3(0, R + 0.15, 0.05), '#1d4ed8');
        this.makeLabel(`Đường kính 2r = ${fmt(2 * R, 2)} (Đừng quên cộng!)`, new THREE.Vector3(0, -0.95, 0.05), '#dc2626');
        return {
          headline: `Chu vi nửa hình tròn: P = πr + 2r = ${fmt(arcLen, 2)} + ${fmt(2 * R, 2)} = ${fmt(perim, 2)}`,
          detail: `Chu vi hình bán nguyệt gồm nửa đường tròn (xanh) CỘNG THÊM đoạn đường kính khép kín 2r (đỏ)!`,
        };
      }

      if (mode === 2) {
        // Quarter-circle perimeter: P = pi*r/2 + 2r
        const ox = -R * 0.45;
        const oy = -R * 0.45;
        const shape = new THREE.Shape();
        shape.moveTo(ox, oy);
        for (let i = 0; i <= 32; i++) {
          const th = (Math.PI * 0.5 * i) / 32;
          shape.lineTo(ox + R * Math.cos(th), oy + R * Math.sin(th));
        }
        shape.closePath();
        this.contentGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.25, side: THREE.DoubleSide })));
        const arcPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 36; i++) {
          const th = (Math.PI * 0.5 * i) / 36;
          arcPts.push(new THREE.Vector3(ox + R * Math.cos(th), oy + R * Math.sin(th), 0.03));
        }
        this.addTubeCurve(arcPts, 0.06, 0x059669);
        this.addCylinderRod(new THREE.Vector3(ox, oy, 0.04), new THREE.Vector3(ox + R, oy, 0.04), 0.065, 0xef4444);
        this.addCylinderRod(new THREE.Vector3(ox, oy, 0.04), new THREE.Vector3(ox, oy + R, 0.04), 0.065, 0xef4444);
        const arcLen = Math.PI * R * 0.5;
        this.makeLabel(`Cung 1/4 = πr/2 = ${fmt(arcLen, 2)}`, new THREE.Vector3(ox + R * 0.85, oy + R * 0.85, 0.05), '#047857');
        this.makeLabel(`2 bán kính = 2r = ${fmt(2 * R, 2)}`, new THREE.Vector3(ox + R * 0.4, oy - 0.48, 0.05), '#dc2626');
        return {
          headline: `Chu vi 1/4 hình tròn: P = πr/2 + 2r = ${fmt(arcLen, 2)} + ${fmt(2 * R, 2)} = ${fmt(arcLen + 2 * R, 2)}`,
          detail: `Gồm 1/4 đường tròn (xanh lá) cộng 2 cạnh bán kính vuông góc (đỏ).`,
        };
      }

      if (mode === 3) {
        // Annulus (Hình vành khăn): R outer, rInner = R * ratio
        const rIn = Math.max(0.4, Math.min(R - 0.35, p.rIn ?? R * 0.55));
        const ringGeo = new THREE.RingGeometry(rIn, R, 64);
        this.contentGroup.add(new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.38, side: THREE.DoubleSide })));
        this.contentGroup.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.045, 16, 64), this.mat(0x2563eb, 0.95)));
        this.contentGroup.add(new THREE.Mesh(new THREE.TorusGeometry(rIn, 0.045, 16, 64), this.mat(0xef4444, 0.95)));
        this.addCylinderRod(new THREE.Vector3(0, 0, 0.04), new THREE.Vector3(R, 0, 0.04), 0.035, 0x2563eb);
        this.addCylinderRod(new THREE.Vector3(0, 0, 0.04), new THREE.Vector3(0, rIn, 0.04), 0.035, 0xef4444);
        const sAnn = Math.PI * (R * R - rIn * rIn);
        const pAnn = 2 * Math.PI * (R + rIn);
        this.makeLabel(`R=${fmt(R, 1)}`, new THREE.Vector3(R * 0.65, -0.35, 0.05), '#1d4ed8');
        this.makeLabel(`r=${fmt(rIn, 1)}`, new THREE.Vector3(-0.35, rIn * 0.55, 0.05), '#dc2626');
        return {
          headline: `Hình vành khăn: S = π(R²-r²) = ${fmt(sAnn, 2)}  |  Tổng chu vi 2 biên = 2π(R+r) = ${fmt(pAnn, 2)}`,
          detail: `Diện tích phần vàng = Hình tròn lớn (R=${fmt(R, 1)}) trừ Hình tròn nhỏ (r=${fmt(rIn, 1)}).`,
        };
      }

      if (mode === 4) {
        // Onion-peel concentric rings unrolled into right triangle (base 2*pi*R, height R)
        const rings = 8;
        const rSmall = 1.45;
        for (let i = 1; i <= rings; i++) {
          const ri = (rSmall * i) / rings;
          const ring = new THREE.Mesh(new THREE.TorusGeometry(ri, 0.035, 12, 56), this.mat(i % 2 === 0 ? 0x3b82f6 : 0x10b981, 0.85));
          ring.position.set(-2.2, 0.2, 0);
          this.contentGroup.add(ring);
        }
        // Unrolled triangle on right: base 2*pi*rSmall*0.42, height rSmall
        const baseLen = 3.2;
        const triH = rSmall * 1.45;
        const tx = 0.6;
        const ty = -0.85;
        const sh = new THREE.Shape();
        sh.moveTo(tx, ty); sh.lineTo(tx + baseLen, ty); sh.lineTo(tx, ty + triH); sh.closePath();
        this.contentGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.3, side: THREE.DoubleSide })));
        for (let i = 1; i <= rings; i++) {
          const frac = i / rings;
          const yL = ty + (1 - frac) * triH;
          this.addCylinderRod(new THREE.Vector3(tx, yL, 0.03), new THREE.Vector3(tx + baseLen * frac, yL, 0.03), 0.032, i % 2 === 0 ? 0x3b82f6 : 0x10b981);
        }
        this.makeLabel('Bóc các vòng đồng tâm', new THREE.Vector3(-2.2, 2.0, 0.05), '#1d4ed8');
        this.makeLabel('Tam giác đáy 2πR, cao R', new THREE.Vector3(2.2, 1.65, 0.05), '#b45309');
        return {
          headline: `Chứng minh bóc vỏ đồng tâm: S = ½ · (2πR) · R = πR² = ${fmt(Math.PI * R * R, 2)}`,
          detail: `Mỗi vòng tròn bán kính x trải ra thành đoạn dài 2πx → xếp chồng từ 0 đến R tạo tam giác diện tích πR²!`,
        };
      }

      // mode === 0: Archimedes inscribed & circumscribed n-gon squeeze proof for Circumference C = 2*pi*R
      const circ = new THREE.Mesh(new THREE.TorusGeometry(R, 0.048, 16, 72), this.mat(0x2563eb, 0.95));
      this.contentGroup.add(circ);
      const rOut = R / Math.cos(Math.PI / nSides);
      const inPts: THREE.Vector3[] = [];
      const outPts: THREE.Vector3[] = [];
      for (let i = 0; i < nSides; i++) {
        const th = (2 * Math.PI * i) / nSides;
        inPts.push(new THREE.Vector3(R * Math.cos(th), R * Math.sin(th), 0.03));
        outPts.push(new THREE.Vector3(rOut * Math.cos(th + Math.PI / nSides), rOut * Math.sin(th + Math.PI / nSides), -0.02));
      }
      for (let i = 0; i < nSides; i++) {
        this.addCylinderRod(inPts[i], inPts[(i + 1) % nSides], 0.038, 0x10b981);
        this.addCylinderRod(outPts[i], outPts[(i + 1) % nSides], 0.032, 0xf59e0b);
      }
      const pIn = 2 * nSides * R * Math.sin(Math.PI / nSides);
      const cExact = 2 * Math.PI * R;
      const pOut = 2 * nSides * R * Math.tan(Math.PI / nSides);
      this.makeLabel(`P_nội (${nSides} cạnh) = ${fmt(pIn, 3)}`, new THREE.Vector3(-2.3, 2.55, 0.05), '#047857');
      this.makeLabel(`P_ngoại = ${fmt(pOut, 3)}`, new THREE.Vector3(2.3, 2.55, 0.05), '#b45309');
      return {
        headline: `Kẹp Archimedes (n=${nSides}): ${fmt(pIn, 3)} < C = 2πR (${fmt(cExact, 3)}) < ${fmt(pOut, 3)}`,
        detail: `Tăng số cạnh n để thấy đa giác nội tiếp (xanh) và ngoại tiếp (vàng) ép sát vào chu vi hình tròn 2πR!`,
      };
    }

    if (variant === 'inversion_3d') {
      const R = p.r ?? 2.0;
      const d = Math.max(0.6, p.dist ?? 2.8);
      const deg = p.deg ?? 28;
      const rad = (deg * Math.PI) / 180;

      // Circle of inversion (O, R)
      const invRing = new THREE.Mesh(
        new THREE.TorusGeometry(R, 0.045, 16, 72),
        this.mat(0x3b82f6, 0.92)
      );
      this.contentGroup.add(invRing);
      this.addPointSphere(new THREE.Vector3(0, 0, 0), 0.12, 0x0f172a);
      this.makeLabel('O', new THREE.Vector3(-0.35, -0.35, 0), '#1e293b');

      // Line x = d (amber)
      this.addCylinderRod(
        new THREE.Vector3(d, -3.2, 0),
        new THREE.Vector3(d, 3.2, 0),
        0.04,
        0xf59e0b
      );
      this.makeLabel(`d: x = ${fmt(d, 1)}`, new THREE.Vector3(d, 3.45, 0), '#b45309');

      // Inverse of line x = d is circle passing through O with center (R^2/(2d), 0), radius R^2/(2d)
      const invRad = (R * R) / (2 * d);
      const imgRing = new THREE.Mesh(
        new THREE.TorusGeometry(invRad, 0.048, 16, 72),
        this.mat(0x10b981, 0.95)
      );
      imgRing.position.set(invRad, 0, 0.04);
      this.contentGroup.add(imgRing);

      // Moving point P on line x = d -> y = d * tan(rad)
      const py = Math.max(-2.8, Math.min(2.8, d * Math.tan(rad)));
      const op = Math.hypot(d, py);
      const opStar = (R * R) / op;
      const P = new THREE.Vector3(d, py, 0);
      const Pstar = new THREE.Vector3((d / op) * opStar, (py / op) * opStar, 0.05);
      this.pointLabels.add({P,'P*':Pstar});

      this.addCylinderRod(new THREE.Vector3(0, 0, 0), P, 0.03, 0x6366f1);
      this.addPointSphere(P, 0.14, 0xf59e0b);
      this.addPointSphere(Pstar, 0.14, 0x10b981);
      this.makeLabel('P', P.clone().add(new THREE.Vector3(0.28, 0.2, 0)), '#b45309');
      this.makeLabel('P*', Pstar.clone().add(new THREE.Vector3(-0.15, 0.35, 0)), '#047857');

      return {
        headline: `OP·OP* = ${fmt(op, 2)}·${fmt(opStar, 2)} = ${fmt(op * opStar, 2)} = R² (${fmt(R * R, 2)})`,
        detail: `Đường thẳng x = ${fmt(d, 1)} (vàng) nghịch đảo qua (O, R) thành đường tròn qua O (xanh lá) bán kính R²/(2d) = ${fmt(invRad, 2)}.`,
      };
    }

    if (variant === 'nine_point_circle_3d') {
      const aDeg = p.aDeg ?? 112;
      const R = 2.6;
      const radA = (aDeg * Math.PI) / 180;
      const radB = (-145 * Math.PI) / 180;
      const radC = (-35 * Math.PI) / 180;
      const A = new THREE.Vector3(R * Math.cos(radA), R * Math.sin(radA), 0);
      const B = new THREE.Vector3(R * Math.cos(radB), R * Math.sin(radB), 0);
      const C = new THREE.Vector3(R * Math.cos(radC), R * Math.sin(radC), 0);
      const O = new THREE.Vector3(0, 0, 0);
      const H = A.clone().add(B).add(C);
      const G = H.clone().multiplyScalar(1 / 3);
      const N = H.clone().multiplyScalar(0.5);

      // Circumcircle (O, R)
      const circ = new THREE.Mesh(
        new THREE.TorusGeometry(R, 0.032, 16, 72),
        this.mat(0x94a3b8, 0.55)
      );
      this.contentGroup.add(circ);

      // Triangle ABC
      this.addCylinderRod(A, B, 0.04, 0x3b82f6);
      this.addCylinderRod(B, C, 0.04, 0x3b82f6);
      this.addCylinderRod(C, A, 0.04, 0x3b82f6);

      // Nine-point circle (N, R/2)
      const nRing = new THREE.Mesh(
        new THREE.TorusGeometry(R * 0.5, 0.052, 16, 72),
        this.mat(0x10b981, 0.95)
      );
      nRing.position.set(N.x, N.y, 0.05);
      this.contentGroup.add(nRing);

      // Euler line O - G - N - H
      this.addCylinderRod(O, H, 0.042, 0xec4899);
      this.addPointSphere(O, 0.11, 0x475569);
      this.addPointSphere(G, 0.11, 0xf59e0b);
      this.addPointSphere(N, 0.12, 0x10b981);
      this.addPointSphere(H, 0.12, 0xef4444);

      // 3 midpoints + 3 Euler midpoints + 3 altitude feet
      const proj = (P: THREE.Vector3, U: THREE.Vector3, V: THREE.Vector3) => {
        const uv = V.clone().sub(U);
        const t = P.clone().sub(U).dot(uv) / Math.max(1e-6, uv.lengthSq());
        return U.clone().addScaledVector(uv, t);
      };
      const midBC = B.clone().add(C).multiplyScalar(0.5);
      const midCA = C.clone().add(A).multiplyScalar(0.5);
      const midAB = A.clone().add(B).multiplyScalar(0.5);
      const eA = A.clone().add(H).multiplyScalar(0.5);
      const eB = B.clone().add(H).multiplyScalar(0.5);
      const eC = C.clone().add(H).multiplyScalar(0.5);
      const fA = proj(A, B, C);
      const fB = proj(B, C, A);
      const fC = proj(C, A, B);
      this.pointLabels.add({A,B,C,O,G,H,N,'M₁':midBC,'M₂':midCA,'M₃':midAB,'H₁':fA,'H₂':fB,'H₃':fC,'E₁':eA,'E₂':eB,'E₃':eC});

      [midBC, midCA, midAB].forEach((pt) => this.addPointSphere(pt.setZ(0.06), 0.1, 0x2563eb));
      [fA, fB, fC].forEach((pt) => this.addPointSphere(pt.setZ(0.06), 0.1, 0xf59e0b));
      [eA, eB, eC].forEach((pt) => this.addPointSphere(pt.setZ(0.06), 0.1, 0xef4444));

      this.makeLabel('A', A.clone().add(new THREE.Vector3(0, 0.32, 0)), '#1d4ed8');
      this.makeLabel('B', B.clone().add(new THREE.Vector3(-0.32, -0.25, 0)), '#1d4ed8');
      this.makeLabel('C', C.clone().add(new THREE.Vector3(0.32, -0.25, 0)), '#1d4ed8');
      this.makeLabel('N (Tâm 9 điểm)', N.clone().add(new THREE.Vector3(0.35, 0.3, 0.1)), '#047857');
      this.makeLabel('H', H.clone().add(new THREE.Vector3(0.25, -0.25, 0.1)), '#dc2626');

      return {
        headline: `Đường tròn 9 điểm Euler: R₉ = R/2 = ${fmt(R * 0.5, 2)}  |  OH = 2·ON = ${fmt(H.length(), 2)}`,
        detail: `3 trung điểm (xanh), 3 chân đường cao (vàng) và 3 trung điểm HA, HB, HC (đỏ) luôn đồng viên trên đường tròn tâm N!`,
      };
    }

    if (variant === 'radical_axis_3d') {
      const r1 = p.r1 ?? 1.35;
      const r2 = p.r2 ?? 1.15;
      const r3 = p.r3 ?? 1.25;
      const O1 = new THREE.Vector3(-1.7, -0.7, 0);
      const O2 = new THREE.Vector3(1.8, -0.5, 0);
      const O3 = new THREE.Vector3(0.1, 1.8, 0);

      const drawCirc = (O: THREE.Vector3, r: number, col: number, name: string) => {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(r, 0.045, 16, 64),
          this.mat(col, 0.9)
        );
        ring.position.copy(O);
        this.contentGroup.add(ring);
        this.addPointSphere(O, 0.1, col);
        this.makeLabel(name, O.clone().add(new THREE.Vector3(0, -0.35, 0.1)), '#1e293b');
      };
      drawCirc(O1, r1, 0x3b82f6, 'O₁');
      drawCirc(O2, r2, 0x10b981, 'O₂');
      drawCirc(O3, r3, 0xf59e0b, 'O₃');

      // Solve radical center K: (x-x1)^2+(y-y1)^2-r1^2 = (x-x2)^2+(y-y2)^2-r2^2
      const a1 = 2 * (O2.x - O1.x);
      const b1 = 2 * (O2.y - O1.y);
      const c1 = O2.x * O2.x + O2.y * O2.y - r2 * r2 - (O1.x * O1.x + O1.y * O1.y - r1 * r1);
      const a2 = 2 * (O3.x - O1.x);
      const b2 = 2 * (O3.y - O1.y);
      const c2 = O3.x * O3.x + O3.y * O3.y - r3 * r3 - (O1.x * O1.x + O1.y * O1.y - r1 * r1);
      const det = a1 * b2 - a2 * b1;
      const kx = (c1 * b2 - c2 * b1) / det;
      const ky = (a1 * c2 - a2 * c1) / det;
      const K = new THREE.Vector3(kx, ky, 0.06);
      this.pointLabels.add({O1,O2,O3,K});

      // Draw 3 radical axes passing through K perpendicular to OiOj
      const drawAxis = (U: THREE.Vector3, V: THREE.Vector3, col: number) => {
        const d = V.clone().sub(U).normalize();
        const perp = new THREE.Vector3(-d.y, d.x, 0);
        this.addCylinderRod(
          K.clone().addScaledVector(perp, -2.5),
          K.clone().addScaledVector(perp, 2.5),
          0.032,
          col
        );
      };
      drawAxis(O1, O2, 0x6366f1);
      drawAxis(O2, O3, 0xec4899);
      drawAxis(O3, O1, 0x14b8a6);

      this.addPointSphere(K, 0.16, 0xef4444);
      this.makeLabel('K (Tâm đẳng phương)', K.clone().add(new THREE.Vector3(0.35, 0.25, 0.1)), '#dc2626');

      const pow1 = K.clone().setZ(0).distanceToSquared(O1) - r1 * r1;
      return {
        headline: `Tâm đẳng phương K(${fmt(kx, 2)}, ${fmt(ky, 2)})  |  P(K/(O₁)) = P(K/(O₂)) = P(K/(O₃)) = ${fmt(pow1, 2)}`,
        detail: `Ba trục đẳng phương từng đôi một của 3 đường tròn luôn đồng quy tại Tâm đẳng phương K!`,
      };
    }

    if (variant === 'simson_steiner_3d') {
      const pDeg = p.pDeg ?? 55;
      const R = 2.5;
      const A = new THREE.Vector3(R * Math.cos(1.95), R * Math.sin(1.95), 0);
      const B = new THREE.Vector3(R * Math.cos(-2.45), R * Math.sin(-2.45), 0);
      const C = new THREE.Vector3(R * Math.cos(-0.55), R * Math.sin(-0.55), 0);
      const pr = (pDeg * Math.PI) / 180;
      const P = new THREE.Vector3(R * Math.cos(pr), R * Math.sin(pr), 0.04);

      const circ = new THREE.Mesh(
        new THREE.TorusGeometry(R, 0.035, 16, 72),
        this.mat(0x94a3b8, 0.65)
      );
      this.contentGroup.add(circ);
      this.addCylinderRod(A, B, 0.04, 0x3b82f6);
      this.addCylinderRod(B, C, 0.04, 0x3b82f6);
      this.addCylinderRod(C, A, 0.04, 0x3b82f6);

      const proj = (Pt: THREE.Vector3, U: THREE.Vector3, V: THREE.Vector3) => {
        const uv = V.clone().sub(U);
        const t = Pt.clone().sub(U).dot(uv) / Math.max(1e-6, uv.lengthSq());
        return U.clone().addScaledVector(uv, t);
      };
      const D = proj(P, B, C).setZ(0.05);
      const E = proj(P, C, A).setZ(0.05);
      const F = proj(P, A, B).setZ(0.05);
      this.pointLabels.add({A,B,C,P,D,E,F});

      // Perpendicular drops
      this.addCylinderRod(P, D, 0.025, 0xf59e0b);
      this.addCylinderRod(P, E, 0.025, 0xf59e0b);
      this.addCylinderRod(P, F, 0.025, 0xf59e0b);

      // Simson line passing through D, E, F
      const pts = [D, E, F].sort((u, v) => u.x - v.x || u.y - v.y);
      const dir = pts[2].clone().sub(pts[0]).normalize();
      this.addCylinderRod(
        pts[0].clone().addScaledVector(dir, -0.7),
        pts[2].clone().addScaledVector(dir, 0.7),
        0.052,
        0x10b981
      );

      this.addPointSphere(P, 0.14, 0xef4444);
      [D, E, F].forEach((pt) => this.addPointSphere(pt, 0.11, 0x10b981));
      this.makeLabel('P', P.clone().add(new THREE.Vector3(0.28, 0.22, 0.1)), '#dc2626');
      this.makeLabel('Đường thẳng Simson (D, E, F thẳng hàng)', pts[1].clone().add(new THREE.Vector3(0, 0.45, 0.1)), '#047857');

      return {
        headline: `Định lý Simson: D, E, F thẳng hàng với mọi P trên (ABC) (góc P = ${fmt(pDeg, 0)}°)`,
        detail: `Di chuyển điểm P quanh đường tròn ngoại tiếp (ABC): 3 hình chiếu vuông góc D, E, F lên 3 cạnh luôn nằm trên một đường thẳng!`,
      };
    }

    if (variant === 'harmonic_bundle_3d') {
      const dist = Math.max(2.2, p.dist ?? 3.4);
      const secDeg = p.secDeg ?? 18;
      const R = 1.65;

      const circ = new THREE.Mesh(
        new THREE.TorusGeometry(R, 0.045, 16, 72),
        this.mat(0x3b82f6, 0.92)
      );
      this.contentGroup.add(circ);

      const P = new THREE.Vector3(dist, 0, 0.04);
      const xPolar = (R * R) / dist;
      const yTan = Math.sqrt(Math.max(0.01, R * R - xPolar * xPolar));
      const A = new THREE.Vector3(xPolar, yTan, 0.04);
      const B = new THREE.Vector3(xPolar, -yTan, 0.04);

      // Tangents PA, PB and polar line AB
      this.addCylinderRod(P, A, 0.032, 0x6366f1);
      this.addCylinderRod(P, B, 0.032, 0x6366f1);
      this.addCylinderRod(
        new THREE.Vector3(xPolar, -2.5, 0.03),
        new THREE.Vector3(xPolar, 2.5, 0.03),
        0.048,
        0x10b981
      );

      // Secant from P at angle secDeg intersecting circle at C, D and polar at Q
      const maxAng = Math.asin(Math.min(0.92, R / dist)) * 0.85;
      const ang = Math.max(-maxAng, Math.min(maxAng, (secDeg * Math.PI) / 180));
      const dir = new THREE.Vector3(-Math.cos(ang), Math.sin(ang), 0);
      // Solve |P + t*dir|^2 = R^2 -> t^2 - 2*dist*cos(ang)*t + (dist^2 - R^2) = 0
      const bCoef = -2 * dist * Math.cos(ang);
      const cCoef = dist * dist - R * R;
      const disc = Math.sqrt(Math.max(0, bCoef * bCoef - 4 * cCoef));
      const tC = (-bCoef - disc) * 0.5;
      const tD = (-bCoef + disc) * 0.5;
      const tQ = (dist - xPolar) / Math.cos(ang);
      const C = P.clone().addScaledVector(dir, tC);
      const D = P.clone().addScaledVector(dir, tD);
      const Q = P.clone().addScaledVector(dir, tQ);
      this.pointLabels.add({A,B,C,D,P,Q});

      this.addCylinderRod(P, D, 0.042, 0xf59e0b);
      this.addPointSphere(P, 0.14, 0xef4444);
      this.addPointSphere(C, 0.12, 0xf59e0b);
      this.addPointSphere(Q, 0.13, 0x10b981);
      this.addPointSphere(D, 0.12, 0xf59e0b);

      const cr = (tC / tD) / ((tQ - tC) / (tD - tQ));
      this.makeLabel('P', P.clone().add(new THREE.Vector3(0.25, 0.25, 0.1)), '#dc2626');
      this.makeLabel('Đối cực AB', new THREE.Vector3(xPolar, 2.7, 0.1), '#047857');
      this.makeLabel('Q', Q.clone().add(new THREE.Vector3(-0.22, 0.28, 0.1)), '#047857');

      return {
        headline: `Hàng điểm điều hòa (P, Q; C, D) = -1   |   Tỉ số kép đo được = -${fmt(Math.abs(cr), 3)}`,
        detail: `Mọi cát tuyến PCD qua cực P cắt đường đối cực AB tại Q đều thỏa PC/PD = QC/QD (bất biến xạ ảnh).`,
      };
    }

    if (variant === 'circle_proof') {
      const r = p.r ?? 2.5;
      const slices = Math.max(6, Math.round(p.slices ?? 16));
      const t = Math.max(0, Math.min(100, p.unfold ?? 0)) / 100;
      const R = r * 0.85;
      const dTheta = (Math.PI * 2) / slices;
      const chordW = 2 * R * Math.sin(dTheta * 0.5);
      const halfPairs = slices * 0.5;
      const rectLen = halfPairs * chordW;

      for (let i = 0; i < slices; i++) {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        const segs = 10;
        const arcPts: THREE.Vector3[] = [new THREE.Vector3(0, 0, 0.006)];
        for (let k = 0; k <= segs; k++) {
          const ang = -dTheta * 0.5 + (dTheta * k) / segs;
          const px = R * Math.cos(ang);
          const py = R * Math.sin(ang);
          shape.lineTo(px, py);
          arcPts.push(new THREE.Vector3(px, py, 0.006));
        }
        shape.closePath();
        const wedge = new THREE.Mesh(
          new THREE.ShapeGeometry(shape),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? 0x3b82f6 : 0xf59e0b,
            transparent: true,
            opacity: 0.92,
            side: THREE.DoubleSide,
          })
        );
        wedge.add(
          new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints(arcPts),
            new THREE.LineBasicMaterial({ color: 0x0f172a })
          )
        );
        wedge.rotation.x = -Math.PI / 2;

        // Start in circle around (0, 0.04, -0.35)
        const startAngle = i * dTheta;
        const startPos = new THREE.Vector3(0, 0.04, -0.35);

        // Mathigon Polypad exact interlocking row:
        // Even (blue) tips at TOP (z = -R/2) pointing DOWN (+Z => shape -Y => rotZ = -PI/2)
        // Odd (amber) tips at BOTTOM (z = +R/2) pointing UP (-Z => shape +Y => rotZ = +PI/2)
        const isEven = i % 2 === 0;
        const pairIdx = Math.floor(i / 2);
        const endX = -rectLen * 0.5 + (pairIdx + (isEven ? 0.25 : 0.75)) * chordW;
        const endZ = isEven ? -R * 0.5 : R * 0.5;
        const endAngle = isEven ? -Math.PI / 2 : Math.PI / 2;

        wedge.position.lerpVectors(startPos, new THREE.Vector3(endX, 0.04, endZ), t);
        wedge.rotation.z = startAngle * (1 - t) + endAngle * t;
        this.contentGroup.add(wedge);
      }

      // Circumference unrolled track below
      const circLen = Math.min(10.5, Math.PI * r * 1.15);
      const track = new THREE.Mesh(new THREE.BoxGeometry(circLen, 0.14, 0.3), this.mat(0x10b981, 0.85));
      track.position.set(0, 0.1, 3.0);
      this.contentGroup.add(track);
      this.makeLabel(`Chu vi trải thẳng C = 2πr ≈ ${fmt(2 * Math.PI * r)} cm`, new THREE.Vector3(0, 0.65, 3.45), '#047857');

      if (t > 0.75) {
        this.makeLabel(`Dài ≈ πr = ${fmt(Math.PI * r)}`, new THREE.Vector3(0, 0.75, -R * 0.85), '#1d4ed8');
        this.makeLabel(`Cao ≈ r = ${fmt(r)}`, new THREE.Vector3(-rectLen * 0.5 - 0.9, 0.75, 0), '#b45309');
      }

      return {
        headline: `C = 2πr ≈ ${fmt(2 * Math.PI * r)} cm   |   S = (πr)·r = πr² ≈ ${fmt(Math.PI * r * r)} cm²`,
        detail: t > 0.8 ? `Đã cắt ${slices} múi và cài thành Hình chữ nhật dài πr, rộng r!` : `Tăng "Trải thành HCN" lên 100% để thấy các múi ghép thành hình chữ nhật πr × r.`,
      };
    }

    if (variant === 'venn_3d') {
      const nA = Math.round(p.nA ?? 12);
      const nB = Math.round(p.nB ?? 10);
      const nAB = Math.min(nA, nB, Math.round(p.nAB ?? 4));
      const discA = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.02, 48), this.mat(0x3b82f6, 0.45));
      discA.position.set(-1.1, 0.02, 0);
      this.contentGroup.add(discA);
      const discB = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.02, 48), this.mat(0x10b981, 0.45));
      discB.position.set(1.1, 0.04, 0);
      this.contentGroup.add(discB);

      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.34, 32), this.mat(0xf59e0b, 0.82));
      core.position.set(0, 0.3, 0);
      this.contentGroup.add(core);

      this.makeLabel(`|A\\B| = ${nA - nAB}`, new THREE.Vector3(-1.9, 0.8, 0), '#1d4ed8');
      this.makeLabel(`|A∩B| = ${nAB}`, new THREE.Vector3(0, 1.0, 0), '#b45309');
      this.makeLabel(`|B\\A| = ${nB - nAB}`, new THREE.Vector3(1.9, 0.8, 0), '#047857');
      return {
        headline: `|A ∪ B| = ${nA} + ${nB} - ${nAB} = ${nA + nB - nAB}`,
        detail: `Phần giao vàng bị đếm 2 lần trong |A| + |B| nên trừ đi 1 lần = ${nA + nB - nAB}.`,
      };
    }

    if (variant === 'squeeze_sinx') {
      const x = p.xRad ?? 0.75;
      const R = 3.2;
      const O = new THREE.Vector3(-1.8, 0.2, 1.5);
      const A = new THREE.Vector3(O.x + R, 0.2, O.z);
      const P = new THREE.Vector3(O.x + R * Math.cos(x), 0.2, O.z - R * Math.sin(x));
      const T = new THREE.Vector3(O.x + R, 0.2, O.z - R * Math.tan(x));
      this.pointLabels.add({O,A,P,T});

      // 1. Outer tangent triangle OAT (amber)
      this.addExtrudedShape([[O.x, -O.z], [A.x, -A.z], [T.x, -T.z]], 0.14, 0xf59e0b, 0.36, -Math.PI / 2, 0.08);

      // 2. Circular sector OAP (green — solid pie sector)
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      for (let k = 0; k <= 24; k++) {
        const ang = (x * k) / 24;
        sh.lineTo(R * Math.cos(ang), R * Math.sin(ang));
      }
      sh.closePath();
      const sec = new THREE.Mesh(
        new THREE.ShapeGeometry(sh),
        new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      );
      sec.rotation.x = -Math.PI / 2;
      sec.position.set(O.x, 0.12, O.z);
      this.contentGroup.add(sec);

      // 3. Inner triangle OAP (blue)
      this.addExtrudedShape([[O.x, -O.z], [A.x, -A.z], [P.x, -P.z]], 0.3, 0x3b82f6, 0.88, -Math.PI / 2, 0.16);
      this.addCylinderRod(O, T, 0.05, 0x334155);
      this.addCylinderRod(A, T, 0.05, 0xf59e0b);

      const sinX = Math.sin(x);
      const tanX = Math.tan(x);
      return {
        headline: `cos(${fmt(x)}) = ${fmt(Math.cos(x), 4)}  <  sin(x)/x = ${fmt(sinX / x, 4)}  <  1`,
        detail: `Diện tích: (1/2)sin x = ${fmt(0.5 * sinX, 3)} < (1/2)x = ${fmt(0.5 * x, 3)} < (1/2)tan x = ${fmt(0.5 * tanX, 3)}.`,
      };
    }

    if (variant === 'ptolemy') {
      const R = 3.0;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.045, 10, 64), this.mat(0x64748b));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.2;
      this.contentGroup.add(ring);

      const degs = [p.angA ?? 35, p.angB ?? 125, p.angC ?? 220, p.angD ?? 300];
      const pts = degs.map((d) => {
        const rad = (d * Math.PI) / 180;
        return new THREE.Vector3(R * Math.cos(rad), 0.25, R * Math.sin(rad));
      });
      const [A, B, C, D] = pts;
      [
        [A, B],
        [B, C],
        [C, D],
        [D, A],
      ].forEach(([u, v]) => this.addCylinderRod(u, v, 0.055, 0x3b82f6));
      this.addCylinderRod(A, C, 0.065, 0xf59e0b);
      this.addCylinderRod(B, D, 0.065, 0xf59e0b);
      ['A', 'B', 'C', 'D'].forEach((lb, idx) => {
        this.addPointSphere(pts[idx], 0.14, 0x10b981);
        this.makeLabel(lb, pts[idx].clone().multiplyScalar(1.18).setY(0.5));
      });
      const ac = A.distanceTo(C);
      const bd = B.distanceTo(D);
      const ab = A.distanceTo(B);
      const cd = C.distanceTo(D);
      const ad = A.distanceTo(D);
      const bc = B.distanceTo(C);
      return {
        headline: `AC·BD = ${fmt(ac * bd, 3)}   |   AB·CD + AD·BC = ${fmt(ab * cd + ad * bc, 3)}`,
        detail: `Tích 2 đường chéo vàng luôn khớp chính xác tổng tích 2 cặp cạnh đối!`,
      };
    }

    if (variant === 'trig_unit') {
      const alphaDeg = p.alphaDeg ?? 30;
      const rad = (alphaDeg * Math.PI) / 180;
      const R = 1.95;
      const cx = -2.0;
      const cy = 0.55;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.045, 12, 64), this.mat(0x64748b));
      ring.position.set(cx, cy, 0);
      this.contentGroup.add(ring);

      const center = new THREE.Vector3(cx, cy, 0);
      const px = cx + R * Math.cos(rad);
      const py = cy + R * Math.sin(rad);
      const P = new THREE.Vector3(px, py, 0);
      const Px = new THREE.Vector3(px, cy, 0);
      this.pointLabels.add({P,Px});

      this.addCylinderRod(new THREE.Vector3(cx - R - 0.45, cy, 0), new THREE.Vector3(4.65, cy, 0), 0.025, 0x94a3b8);
      this.addCylinderRod(new THREE.Vector3(cx, cy - R - 0.45, 0), new THREE.Vector3(cx, cy + R + 0.45, 0), 0.025, 0x94a3b8);
      this.addCylinderRod(new THREE.Vector3(0.45, cy - R - 0.35, 0), new THREE.Vector3(0.45, cy + R + 0.35, 0), 0.025, 0x94a3b8);

      this.addCylinderRod(center, P, 0.055, 0xf59e0b);
      this.addCylinderRod(center, Px, 0.06, 0x3b82f6);
      this.addCylinderRod(Px, P, 0.06, 0x10b981);
      this.addPointSphere(P, 0.13, 0xf59e0b);

      const waveStartX = 0.45;
      const waveLen = 4.1;
      const wavePts: THREE.Vector3[] = [];
      for (let i = 0; i <= 56; i++) {
        const u = i / 56;
        const x = waveStartX + u * waveLen;
        const t = rad - u * Math.PI * 2;
        wavePts.push(new THREE.Vector3(x, cy + R * Math.sin(t), 0));
      }
      this.addTubeCurve(wavePts, 0.052, 0x10b981);
      this.addCylinderRod(P, wavePts[0], 0.03, 0x10b981, 0.55);
      this.addPointSphere(wavePts[0], 0.1, 0x10b981);

      this.makeLabel('cos α', new THREE.Vector3((cx + px) * 0.5, cy - 0.38, 0), '#1d4ed8', 'rgba(255,255,255,0.88)', 0.72);
      this.makeLabel('sin α', new THREE.Vector3(px + 0.42, (cy + py) * 0.5, 0), '#047857', 'rgba(255,255,255,0.88)', 0.72);
      this.makeLabel('y = sin(x)', new THREE.Vector3(2.5, cy + R + 0.45, 0), '#047857', 'rgba(255,255,255,0.88)', 0.78);

      return {
        headline: `α = ${alphaDeg}°  |  sin(α) = ${fmt(Math.sin(rad), 3)}  |  cos(α) = ${fmt(Math.cos(rad), 3)}`,
        detail: `sin²(α) + cos²(α) = 1; đường xanh lá nối trực tiếp tung độ sin(α) sang đồ thị sóng y = sin(x) bên phải.`,
      };
    }

    if (variant === 'trig_symmetry') {
      const alphaDeg = p.alphaDeg ?? p.deg ?? 35;
      const mode = Math.round(p.mode ?? 0); // 0: -a, 1: 180-a, 2: 90-a, 3: 180+a, 4: 90+a
      const R = 3.0;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.055, 12, 64), this.mat(0x64748b));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.2;
      this.contentGroup.add(ring);
      this.addCylinderRod(new THREE.Vector3(-3.8, 0.2, 0), new THREE.Vector3(3.8, 0.2, 0), 0.03, 0x94a3b8);
      this.addCylinderRod(new THREE.Vector3(0, 0.2, -3.8), new THREE.Vector3(0, 0.2, 3.8), 0.03, 0x94a3b8);

      const rad = (alphaDeg * Math.PI) / 180;
      const betaDeg =
        mode === 0
          ? -alphaDeg
          : mode === 1
            ? 180 - alphaDeg
            : mode === 2
              ? 90 - alphaDeg
              : mode === 3
                ? 180 + alphaDeg
                : 90 + alphaDeg;
      const rad2 = (betaDeg * Math.PI) / 180;

      const O = new THREE.Vector3(0, 0.2, 0);
      const P1 = new THREE.Vector3(R * Math.cos(rad), 0.2, -R * Math.sin(rad));
      const P2 = new THREE.Vector3(R * Math.cos(rad2), 0.2, -R * Math.sin(rad2));
      this.pointLabels.add({O,P1,P2});

      this.addCylinderRod(O, P1, 0.06, 0x3b82f6);
      this.addCylinderRod(O, P2, 0.06, 0xf59e0b);
      this.addCylinderRod(P1, P2, 0.035, 0x10b981, 0.75);
      this.addPointSphere(P1, 0.15, 0x3b82f6);
      this.addPointSphere(P2, 0.15, 0xf59e0b);

      if (mode === 2) {
        this.addCylinderRod(new THREE.Vector3(-3.2, 0.2, 3.2), new THREE.Vector3(3.2, 0.2, -3.2), 0.04, 0x8b5cf6, 0.7);
      }

      this.makeLabel(`P(${alphaDeg}°)`, P1.clone().add(new THREE.Vector3(0, 0.48, 0)), '#1d4ed8');
      const modeNames = [
        'Cos đối (-α)',
        'Sin bù (180°-α)',
        'Phụ chéo (90°-α)',
        'Hơn kém π (180°+α)',
        'Hơn kém π/2 (90°+α)',
      ];
      this.makeLabel(`P'(${betaDeg}°)`, P2.clone().add(new THREE.Vector3(0, 0.48, 0)), '#b45309');

      return {
        headline: `${modeNames[mode] || modeNames[0]}: cos=${fmt(Math.cos(rad2), 3)} | sin=${fmt(Math.sin(rad2), 3)}`,
        detail:
          mode === 4
            ? `Xoay P(${alphaDeg}°) ngược chiều kim đồng hồ 90° ⇒ sin(90°+α) = cos α = ${fmt(Math.cos(rad), 3)}, cos(90°+α) = -sin α = ${fmt(-Math.sin(rad), 3)}.`
            : `Gốc α=${alphaDeg}° có (cos=${fmt(Math.cos(rad), 3)}; sin=${fmt(Math.sin(rad), 3)}). Đối xứng trực quan trên đường tròn đơn vị!`,
      };
    }

    if (variant === 'trig_sum_proof') {
      const aDeg = p.alphaDeg ?? p.aDeg ?? 30;
      const bDeg = p.betaDeg ?? p.bDeg ?? 25;
      const a = (aDeg * Math.PI) / 180;
      const b = (bDeg * Math.PI) / 180;
      const sc = 4.6;
      const O = new THREE.Vector3(-2.0, 0.2, 1.8);
      const cosB = Math.cos(b);
      const sinB = Math.sin(b);
      const Q = O.clone().add(new THREE.Vector3(sc * cosB * Math.cos(a), 0, -sc * cosB * Math.sin(a)));
      const P = O.clone().add(new THREE.Vector3(sc * Math.cos(a + b), 0, -sc * Math.sin(a + b)));
      const Qx = new THREE.Vector3(Q.x, 0.2, O.z);
      const Px = new THREE.Vector3(P.x, 0.2, O.z);
      const Rcorner = new THREE.Vector3(P.x, 0.2, Q.z);
      this.pointLabels.add({O,Q,P,Qx,Px});

      this.addCylinderRod(O, P, 0.065, 0xf59e0b);
      this.addCylinderRod(O, Q, 0.055, 0x3b82f6);
      this.addCylinderRod(Q, P, 0.055, 0x10b981);
      this.addCylinderRod(O, Qx, 0.045, 0x64748b);
      this.addCylinderRod(Qx, Q, 0.055, 0x3b82f6);
      this.addCylinderRod(Q, Rcorner, 0.045, 0xef4444);
      this.addCylinderRod(Rcorner, P, 0.055, 0x10b981);
      this.addCylinderRod(Px, P, 0.04, 0xf59e0b, 0.65);

      this.addPointSphere(O, 0.13, 0x475569);
      this.addPointSphere(Q, 0.13, 0x3b82f6);
      this.addPointSphere(P, 0.15, 0xf59e0b);

      this.makeLabel('OP = 1', O.clone().lerp(P, 0.5).add(new THREE.Vector3(-0.3, 0.45, -0.15)), '#b45309');
      this.makeLabel('sin(a)·cos(b)', Qx.clone().lerp(Q, 0.5).add(new THREE.Vector3(0.6, 0.4, 0)), '#1d4ed8');
      this.makeLabel('cos(a)·sin(b)', Rcorner.clone().lerp(P, 0.5).add(new THREE.Vector3(-0.7, 0.4, 0)), '#047857');

      const s1 = Math.sin(a) * cosB;
      const s2 = Math.cos(a) * sinB;
      return {
        headline: `sin(${aDeg}°+${bDeg}°) = ${fmt(s1, 3)} + ${fmt(s2, 3)} = ${fmt(s1 + s2, 3)}`,
        detail: `cos(${aDeg}°+${bDeg}°) = ${fmt(Math.cos(a) * cosB, 3)} - ${fmt(Math.sin(a) * sinB, 3)} = ${fmt(Math.cos(a + b), 3)}. Hai tam giác vuông ghép chồng chứng minh trực tiếp!`,
      };
    }

    if (variant === 'trig_eq_circle') {
      const mVal = Math.max(-1, Math.min(1, p.mVal ?? p.m ?? 0.5));
      const eqMode = Math.round(p.eqMode ?? p.fnMode ?? 0); // 0: sin x = m, 1: cos x = m
      const R = 3.0;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.055, 12, 64), this.mat(0x64748b));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.2;
      this.contentGroup.add(ring);
      this.addCylinderRod(new THREE.Vector3(-3.8, 0.2, 0), new THREE.Vector3(3.8, 0.2, 0), 0.03, 0x94a3b8);
      this.addCylinderRod(new THREE.Vector3(0, 0.2, -3.8), new THREE.Vector3(0, 0.2, 3.8), 0.03, 0x94a3b8);

      const O = new THREE.Vector3(0, 0.2, 0);
      let d1 = 0;
      let d2 = 0;
      if (eqMode === 0) {
        const zLine = -R * mVal;
        this.addCylinderRod(new THREE.Vector3(-3.6, 0.2, zLine), new THREE.Vector3(3.6, 0.2, zLine), 0.05, 0x10b981);
        const rad1 = Math.asin(mVal);
        const rad2 = Math.PI - rad1;
        d1 = (rad1 * 180) / Math.PI;
        d2 = (rad2 * 180) / Math.PI;
        const P1 = new THREE.Vector3(R * Math.cos(rad1), 0.2, -R * Math.sin(rad1));
        const P2 = new THREE.Vector3(R * Math.cos(rad2), 0.2, -R * Math.sin(rad2));
        this.pointLabels.add({O,P1,P2});
        this.addCylinderRod(O, P1, 0.055, 0xf59e0b);
        this.addCylinderRod(O, P2, 0.055, 0x3b82f6);
        this.addPointSphere(P1, 0.16, 0xf59e0b);
        this.addPointSphere(P2, 0.16, 0x3b82f6);
        this.makeLabel(`x1=${fmt(d1, 1)}°`, P1.clone().add(new THREE.Vector3(0.3, 0.45, 0)), '#b45309');
        this.makeLabel(`x2=${fmt(d2, 1)}°`, P2.clone().add(new THREE.Vector3(-0.3, 0.45, 0)), '#1d4ed8');
        return {
          headline: `sin(x) = ${fmt(mVal, 2)}  =>  x₁ = ${fmt(d1, 1)}° + k360°  |  x₂ = ${fmt(d2, 1)}° + k360°`,
          detail: `Đường nằm ngang y = ${fmt(mVal, 2)} cắt đường tròn tại 2 điểm bù nhau x₁ và 180° - x₁.`,
        };
      }
      const xLine = R * mVal;
      this.addCylinderRod(new THREE.Vector3(xLine, 0.2, -3.6), new THREE.Vector3(xLine, 0.2, 3.6), 0.05, 0x10b981);
      const rad1 = Math.acos(mVal);
      d1 = (rad1 * 180) / Math.PI;
      d2 = -d1;
      const P1 = new THREE.Vector3(R * Math.cos(rad1), 0.2, -R * Math.sin(rad1));
      const P2 = new THREE.Vector3(R * Math.cos(-rad1), 0.2, -R * Math.sin(-rad1));
      this.pointLabels.add({O,P1,P2});
      this.addCylinderRod(O, P1, 0.055, 0xf59e0b);
      this.addCylinderRod(O, P2, 0.055, 0x3b82f6);
      this.addPointSphere(P1, 0.16, 0xf59e0b);
      this.addPointSphere(P2, 0.16, 0x3b82f6);
      this.makeLabel(`+${fmt(d1, 1)}°`, P1.clone().add(new THREE.Vector3(0, 0.45, -0.3)), '#b45309');
      this.makeLabel(`-${fmt(d1, 1)}°`, P2.clone().add(new THREE.Vector3(0, 0.45, 0.3)), '#1d4ed8');
      return {
        headline: `cos(x) = ${fmt(mVal, 2)}  =>  x = ±${fmt(d1, 1)}° + k360°`,
        detail: `Đường thẳng đứng x = ${fmt(mVal, 2)} cắt đường tròn tại 2 điểm đối xứng qua trục Ox.`,
      };
    }

    if (variant === 'sector_segment_3d') {
      const r = p.r ?? 3;
      const deg = Math.max(20, Math.min(180, p.deg ?? 90));
      const split = Math.max(0, Math.min(100, p.splitPct ?? 40)) / 100;
      const R = Math.min(3.3, r * 0.95);
      const theta = (deg * Math.PI) / 180;
      const aStart = -theta * 0.5;
      const aEnd = theta * 0.5;

      // Full base ring outline
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.035, 10, 64), this.mat(0x94a3b8, 0.55));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.15;
      this.contentGroup.add(ring);

      // Triangle OAB (slides backward along -X when split > 0)
      const triShape = new THREE.Shape();
      triShape.moveTo(0, 0);
      triShape.lineTo(R * Math.cos(aStart), R * Math.sin(aStart));
      triShape.lineTo(R * Math.cos(aEnd), R * Math.sin(aEnd));
      triShape.closePath();
      const triMesh = new THREE.Mesh(
        new THREE.ShapeGeometry(triShape),
        new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.82, side: THREE.DoubleSide })
      );
      triMesh.rotation.x = -Math.PI / 2;
      triMesh.position.set(-split * 1.4, 0.04, 0);
      this.contentGroup.add(triMesh);

      // Segment (viên phân) slides slightly forward along +X
      const segShape = new THREE.Shape();
      segShape.moveTo(R * Math.cos(aStart), R * Math.sin(aStart));
      segShape.absarc(0, 0, R, aStart, aEnd, false);
      segShape.closePath();
      const segMesh = new THREE.Mesh(
        new THREE.ShapeGeometry(segShape),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
      );
      segMesh.rotation.x = -Math.PI / 2;
      segMesh.position.set(split * 0.9, 0.05, 0);
      this.contentGroup.add(segMesh);

      const sQuat = 0.5 * r * r * theta;
      const sTri = 0.5 * r * r * Math.sin(theta);
      const sSeg = sQuat - sTri;
      this.makeLabel(`ΔOAB = ${fmt(sTri)}`, new THREE.Vector3(-split * 1.4 + R * 0.35, 0.85, 0), '#1d4ed8');
      this.makeLabel(`Viên phân = ${fmt(sSeg)}`, new THREE.Vector3(split * 0.9 + R * 0.9, 0.9, 0), '#b45309');

      return {
        headline: `S_quạt = ${fmt(sQuat)}  |  S_viên phân = ${fmt(sQuat)} - ${fmt(sTri)} = ${fmt(sSeg)}`,
        detail: `Cung l = R·θ = ${fmt(r * theta)} (góc ${deg}°). Tách tam giác xanh ΔOAB để lộ đúng phần viên phân vàng!`,
      };
    }

    if (variant === 'inscribed_angle') {
      const arcDeg = p.arcDeg ?? 110;
      const mPosDeg = p.mPosDeg ?? 90;
      const R = 3.2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 12, 64), this.mat(0x94a3b8));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.25;
      this.contentGroup.add(ring);

      const half = (arcDeg * 0.5 * Math.PI) / 180;
      const aA = Math.PI * 0.5 + half;
      const aB = Math.PI * 0.5 - half;
      const aM = -Math.PI * 0.5 + (((mPosDeg - 90) * Math.PI) / 180) * 0.65;
      const O = new THREE.Vector3(0, 0.25, 0);
      const A = new THREE.Vector3(R * Math.cos(aA), 0.25, R * Math.sin(aA));
      const B = new THREE.Vector3(R * Math.cos(aB), 0.25, R * Math.sin(aB));
      const M = new THREE.Vector3(R * Math.cos(aM), 0.25, R * Math.sin(aM));
      this.pointLabels.add({O,A,B,M});

      this.addCylinderRod(A, O, 0.05, 0xf59e0b);
      this.addCylinderRod(O, B, 0.05, 0xf59e0b);
      this.addCylinderRod(A, M, 0.06, 0x3b82f6);
      this.addCylinderRod(M, B, 0.06, 0x3b82f6);
      this.addPointSphere(O, 0.13, 0xf59e0b);
      this.addPointSphere(M, 0.15, 0x3b82f6);
      this.makeLabel(`O (${arcDeg}°)`, O.clone().add(new THREE.Vector3(0, 0.5, 0)), '#b45309');
      this.makeLabel(`M (${fmt(arcDeg / 2)}°)`, M.clone().add(new THREE.Vector3(0, 0.5, 0)), '#1d4ed8');
      return {
        headline: `Góc ở tâm ∠AOB = ${arcDeg}°   =>   Góc nội tiếp ∠AMB = ${fmt(arcDeg / 2)}°`,
        detail: `Di chuyển điểm M trên cung lớn AB thì số đo ∠AMB luôn không đổi bằng ${fmt(arcDeg / 2)}°.`,
      };
    }

    if (variant === 'tangent_chord') {
      const deg = Math.max(30, Math.min(180, p.deg ?? 100));
      const r = Math.max(2, Math.min(4, p.r ?? 3));
      const R = Math.min(3.1, r * 0.92);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.055, 12, 64), this.mat(0x64748b));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.25;
      this.contentGroup.add(ring);

      const angA = Math.PI * 0.5;
      const radArc = (deg * Math.PI) / 180;
      const angB = angA - radArc;
      const angM = -Math.PI * 0.6;
      const O = new THREE.Vector3(0, 0.25, 0);
      const A = new THREE.Vector3(R * Math.cos(angA), 0.25, R * Math.sin(angA));
      const B = new THREE.Vector3(R * Math.cos(angB), 0.25, R * Math.sin(angB));
      const M = new THREE.Vector3(R * Math.cos(angM), 0.25, R * Math.sin(angM));
      this.pointLabels.add({O,A,B,M});
      const Tright = new THREE.Vector3(3.4, 0.25, R);
      const Tleft = new THREE.Vector3(-1.8, 0.25, R);

      this.addCylinderRod(Tleft, Tright, 0.065, 0x10b981);
      this.addCylinderRod(A, B, 0.065, 0x3b82f6);
      this.addCylinderRod(O, A, 0.05, 0xf59e0b);
      this.addCylinderRod(O, B, 0.05, 0xf59e0b);
      this.addCylinderRod(A, M, 0.04, 0x0ea5e9, 0.72);
      this.addCylinderRod(B, M, 0.04, 0x0ea5e9, 0.72);

      this.addPointSphere(O, 0.13, 0xf59e0b);
      this.addPointSphere(A, 0.15, 0x10b981);
      this.addPointSphere(B, 0.14, 0x3b82f6);
      this.addPointSphere(M, 0.13, 0x0ea5e9);

      this.makeLabel(`O (${deg}°)`, O.clone().add(new THREE.Vector3(-0.35, 0.45, -0.2)), '#b45309');
      this.makeLabel(`A (∠xAB=${fmt(deg / 2, 1)}°)`, A.clone().add(new THREE.Vector3(0, 0.48, 0.55)), '#047857');
      this.makeLabel('x', Tright.clone().add(new THREE.Vector3(0.25, 0.35, 0)), '#047857');
      this.makeLabel('B', B.clone().add(new THREE.Vector3(0.35, 0.4, 0)), '#1d4ed8');
      this.makeLabel(`M (${fmt(deg / 2, 1)}°)`, M.clone().add(new THREE.Vector3(-0.35, 0.42, -0.3)), '#0284c7');

      return {
        headline: `∠xAB = ${fmt(deg / 2, 1)}° = 1/2 sđ cung AB (${deg}°) = ∠AMB`,
        detail: `Tiếp tuyến Ax vuông góc bán kính OA; xoay dây AB để thấy ∠xAB luôn bằng nửa góc ở tâm ∠AOB.`,
      };
    }

    if (variant === 'power_of_point') {
      const r = p.r ?? 3;
      const d = Math.max(r + 0.5, p.distP ?? 5);
      const secDeg = ((p.secantDeg ?? 22) * Math.PI) / 180;
      const sc = 0.72;
      const R = r * sc;
      const D = d * sc;

      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 12, 64), this.mat(0x64748b));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(-1.0, 0.25, 0);
      this.contentGroup.add(ring);

      const O = new THREE.Vector3(-1.0, 0.25, 0);
      const P = new THREE.Vector3(-1.0 + D, 0.25, 0);
      const phiT = Math.acos(R / D);
      const T = new THREE.Vector3(-1.0 + R * Math.cos(phiT), 0.25, -R * Math.sin(phiT));
      this.addCylinderRod(P, T, 0.065, 0xf59e0b);
      this.addCylinderRod(O, T, 0.04, 0x94a3b8);

      const hPerp = D * Math.sin(secDeg);
      if (hPerp < R) {
        const dx = Math.sqrt(R * R - hPerp * hPerp);
        const dir = new THREE.Vector3(-Math.cos(secDeg), 0, Math.sin(secDeg));
        const projDist = D * Math.cos(secDeg);
        const A = P.clone().addScaledVector(dir, projDist - dx);
        const B = P.clone().addScaledVector(dir, projDist + dx);
        this.pointLabels.add({O,P,T,A,B});
        this.addCylinderRod(P, B, 0.06, 0x3b82f6);
        this.addPointSphere(A, 0.12, 0x3b82f6);
        this.addPointSphere(B, 0.12, 0x3b82f6);
      }
      this.addPointSphere(P, 0.15, 0xef4444);
      this.addPointSphere(T, 0.14, 0xf59e0b);
      this.makeLabel('P', P.clone().add(new THREE.Vector3(0, 0.45, 0)), '#dc2626');
      this.makeLabel('T', T.clone().add(new THREE.Vector3(0, 0.45, 0)), '#b45309');

      const powVal = d * d - r * r;
      return {
        headline: `PA · PB = PT² = ${fmt(d)}² - ${fmt(r)}² = ${fmt(powVal)}   (PT = ${fmt(Math.sqrt(powVal))})`,
        detail: `Xoay góc cát tuyến PAB, giá trị phương tích ${fmt(powVal)} luôn bất biến.`,
      };
    }

    if (variant === 'ellipse') {
      const a = p.a ?? 4;
      const b = Math.min(a - 0.3, p.b ?? 3);
      const t = ((p.tDeg ?? 50) * Math.PI) / 180;
      const c = Math.sqrt(a * a - b * b);
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 64; i++) {
        const ang = (i / 64) * Math.PI * 2;
        pts.push(new THREE.Vector3(a * Math.cos(ang), 0.25, b * Math.sin(ang)));
      }
      this.addTubeCurve(pts, 0.055, 0x3b82f6);
      const F1 = new THREE.Vector3(-c, 0.25, 0);
      const F2 = new THREE.Vector3(c, 0.25, 0);
      const M = new THREE.Vector3(a * Math.cos(t), 0.25, b * Math.sin(t));
      this.pointLabels.add({F1,F2,M});
      this.addPointSphere(F1, 0.14, 0xf59e0b);
      this.addPointSphere(F2, 0.14, 0xf59e0b);
      this.addPointSphere(M, 0.16, 0x10b981);
      this.addCylinderRod(F1, M, 0.055, 0xf59e0b);
      this.addCylinderRod(F2, M, 0.055, 0x10b981);
      this.makeLabel('F1', F1.clone().add(new THREE.Vector3(0, 0.45, 0)), '#b45309');
      this.makeLabel('F2', F2.clone().add(new THREE.Vector3(0, 0.45, 0)), '#b45309');
      this.makeLabel('M', M.clone().add(new THREE.Vector3(0, 0.45, 0)), '#047857');
      const d1 = Math.hypot(M.x - F1.x, M.z - F1.z);
      const d2 = Math.hypot(M.x - F2.x, M.z - F2.z);
      return {
        headline: `MF₁ + MF₂ = ${fmt(d1)} + ${fmt(d2)} = ${fmt(2 * a)} = 2a`,
        detail: `Tiêu cự c = √(a² - b²) = ${fmt(c)}.`,
      };
    }

    if (variant === 'complex_loci_2d') {
      const mode = Math.round(p.mode ?? 0);
      const deg = p.deg ?? 45;
      const rad = (deg * Math.PI) / 180;
      const cy = 0.5;
      this.addCylinderRod(new THREE.Vector3(-4.2, cy, 0), new THREE.Vector3(4.2, cy, 0), 0.025, 0x94a3b8);
      this.addCylinderRod(new THREE.Vector3(0, cy - 3.0, 0), new THREE.Vector3(0, cy + 3.0, 0), 0.025, 0x94a3b8);
      this.makeLabel('Re(z)', new THREE.Vector3(4.0, cy - 0.35, 0), '#475569', 'rgba(255,255,255,0.85)', 0.72);
      this.makeLabel('Im(z)', new THREE.Vector3(0.45, cy + 2.85, 0), '#475569', 'rgba(255,255,255,0.85)', 0.72);

      if (mode === 1) {
        const A = new THREE.Vector3(-1.8, cy - 0.6, 0);
        const B = new THREE.Vector3(1.8, cy + 0.8, 0);
        const mid = A.clone().add(B).multiplyScalar(0.5);
        const dir = B.clone().sub(A);
        const perp = new THREE.Vector3(-dir.y, dir.x, 0).normalize();
        const tSlide = ((deg - 180) / 180) * 2.2;
        const M = mid.clone().addScaledVector(perp, tSlide);
        this.pointLabels.add({A,B,M});
        this.addCylinderRod(mid.clone().addScaledVector(perp, -2.5), mid.clone().addScaledVector(perp, 2.5), 0.05, 0x10b981);
        this.addCylinderRod(A, B, 0.03, 0x94a3b8, 0.6);
        this.addCylinderRod(A, M, 0.045, 0x3b82f6);
        this.addCylinderRod(B, M, 0.045, 0xf59e0b);
        this.addPointSphere(A, 0.12, 0x2563eb);
        this.addPointSphere(B, 0.12, 0xd97706);
        this.addPointSphere(M, 0.14, 0xef4444);
        const dA = M.distanceTo(A);
        const dB = M.distanceTo(B);
        return {
          headline: `Quỹ tích Trung trực: |z - z₁| = ${fmt(dA, 2)} = |z - z₂| = ${fmt(dB, 2)}`,
          detail: `Điểm M(z) chạy dọc đường trung trực xanh lá luôn cách đều hai điểm cố định z₁ và z₂.`,
          specialState: { kind: 'equality', badge: 'CÁCH ĐỀU z₁, z₂', message: '|z - z₁| = |z - z₂| luôn được bảo toàn trên toàn đường trung trực!' },
        };
      }
      if (mode === 2) {
        const a = Math.max(2.0, Math.min(3.4, p.r ?? 2.6));
        const c = a * 0.65;
        const b = Math.sqrt(a * a - c * c);
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 72; i++) {
          const th = (i / 72) * Math.PI * 2;
          pts.push(new THREE.Vector3(a * Math.cos(th), cy + b * Math.sin(th), 0));
        }
        this.addTubeCurve(pts, 0.048, 0x3b82f6);
        const F1 = new THREE.Vector3(-c, cy, 0);
        const F2 = new THREE.Vector3(c, cy, 0);
        const M = new THREE.Vector3(a * Math.cos(rad), cy + b * Math.sin(rad), 0);
        this.pointLabels.add({F1,F2,M});
        this.addCylinderRod(F1, M, 0.045, 0x10b981);
        this.addCylinderRod(F2, M, 0.045, 0xf59e0b);
        this.addPointSphere(F1, 0.12, 0x10b981);
        this.addPointSphere(F2, 0.12, 0xf59e0b);
        this.addPointSphere(M, 0.14, 0xef4444);
        const d1 = M.distanceTo(F1);
        const d2 = M.distanceTo(F2);
        return {
          headline: `Quỹ tích Elip phức: |z + c| + |z - c| = ${fmt(d1, 2)} + ${fmt(d2, 2)} = ${fmt(2 * a, 2)} = 2a`,
          detail: `Tập hợp điểm M(z) thỏa tổng khoảng cách tới 2 tiêu điểm F₁(-c), F₂(c) không đổi bằng 2a.`,
        };
      }

      const R = Math.max(0.8, Math.min(2.2, p.r ?? 1.4));
      const I = new THREE.Vector3(1.2, cy + 0.8, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.045, 12, 64), this.mat(0x3b82f6));
      ring.position.copy(I);
      this.contentGroup.add(ring);
      const M = new THREE.Vector3(I.x + R * Math.cos(rad), I.y + R * Math.sin(rad), 0);
      const O = new THREE.Vector3(0, cy, 0);
      this.pointLabels.add({I,M,O});
      this.addCylinderRod(I, M, 0.04, 0x10b981);
      this.addCylinderRod(O, M, 0.05, 0xf59e0b);
      this.addCylinderRod(O, I, 0.03, 0x94a3b8, 0.6);
      this.addPointSphere(I, 0.12, 0x2563eb);
      this.addPointSphere(M, 0.14, 0xef4444);
      const dOI = O.distanceTo(I);
      const modZ = O.distanceTo(M);
      const modMax = dOI + R;
      const modMin = Math.abs(dOI - R);
      const isExtremum = Math.abs(modZ - modMax) < 0.08 || Math.abs(modZ - modMin) < 0.08;
      return {
        headline: `|z - z₀| = R = ${fmt(R, 2)}   |   |z| = ${fmt(modZ, 2)} ∈ [${fmt(modMin, 2)}; ${fmt(modMax, 2)}]`,
        detail: `Cực trị môđun: |z|_max = OI + R = ${fmt(modMax, 2)}, |z|_min = |OI - R| = ${fmt(modMin, 2)} khi O, I, M thẳng hàng!`,
        specialState: isExtremum
          ? { kind: 'optimal', badge: 'CỰC TRỊ MÔĐUN |z|', message: 'Ba điểm O, I, M thẳng hàng ⇒ |z| đạt giá trị lớn nhất hoặc nhỏ nhất!' }
          : undefined,
      };
    }

    if (variant === 'menelaus') {
      const rCE = Math.max(0.35, Math.min(2.5, p.rCE ?? 1.5));
      const rAF = Math.max(0.35, Math.min(2.5, p.rBD ?? p.rAF ?? 0.6));
      const A = new THREE.Vector3(-0.3, 0.25, -2.5);
      const B = new THREE.Vector3(-2.6, 0.25, 1.9);
      const C = new THREE.Vector3(1.4, 0.25, 1.9);
      const E = C.clone().lerp(A, rCE / (1 + rCE));
      const F = A.clone().lerp(B, rAF / (1 + rAF));
      // Line EF intersects line BC (z = 1.9) at D
      const dz = E.z - F.z;
      const tLine = Math.abs(dz) > 1e-4 ? (1.9 - F.z) / dz : 2.0;
      const D = new THREE.Vector3(F.x + tLine * (E.x - F.x), 0.25, 1.9);
      this.pointLabels.add({A,B,C,D,E,F});
      const dDB = D.distanceTo(B);
      const dDC = D.distanceTo(C);
      const dEC = E.distanceTo(C);
      const dEA = E.distanceTo(A);
      const dFA = F.distanceTo(A);
      const dFB = F.distanceTo(B);
      const prod = (dDB / Math.max(1e-4, dDC)) * (dEC / Math.max(1e-4, dEA)) * (dFA / Math.max(1e-4, dFB));

      this.addCylinderRod(A, B, 0.06, 0x3b82f6);
      this.addCylinderRod(B, C, 0.06, 0x3b82f6);
      this.addCylinderRod(C, A, 0.06, 0x3b82f6);
      // Extension of BC to D
      this.addCylinderRod(C, D, 0.04, 0x94a3b8, 0.75);
      // Menelaus transversal line through F, E, D
      const dir = D.clone().sub(F).normalize();
      this.addCylinderRod(F.clone().addScaledVector(dir, -0.7), D.clone().addScaledVector(dir, 0.7), 0.055, 0xf59e0b);

      [A, B, C].forEach((v) => this.addPointSphere(v, 0.11, 0x1d4ed8));
      [D, E, F].forEach((v) => this.addPointSphere(v, 0.14, 0xef4444));
      this.makeLabel('A', A.clone().add(new THREE.Vector3(0, 0.3, -0.35)), '#0f172a');
      this.makeLabel('B', B.clone().add(new THREE.Vector3(-0.35, 0.3, 0.25)), '#0f172a');
      this.makeLabel('C', C.clone().add(new THREE.Vector3(0.2, 0.3, 0.35)), '#0f172a');
      this.makeLabel('D', D.clone().add(new THREE.Vector3(0.25, 0.35, 0.25)), '#dc2626');
      this.makeLabel('E', E.clone().add(new THREE.Vector3(0.35, 0.35, -0.1)), '#dc2626');
      this.makeLabel('F', F.clone().add(new THREE.Vector3(-0.38, 0.35, -0.1)), '#dc2626');

      return {
        headline: `(DB/DC)·(EC/EA)·(FA/FB) = ${fmt(dDB / dDC)} × ${fmt(dEC / dEA)} × ${fmt(dFA / dFB)} = ${fmt(prod, 3)}`,
        detail: `Cát tuyến vàng cắt cạnh AB tại F, cạnh AC tại E và phần kéo dài BC tại D: 3 điểm D, E, F thẳng hàng ⇔ tích 3 tỉ số = 1!`,
      };
    }

    // ceva
    const rBD = p.rBD ?? 1;
    const rCE = p.rCE ?? 1;
    const rAF = 1 / (rBD * rCE);
    const A = new THREE.Vector3(0, 0.25, -2.8);
    const B = new THREE.Vector3(-3.2, 0.25, 2.2);
    const C = new THREE.Vector3(3.2, 0.25, 2.2);
    const D = B.clone().lerp(C, rBD / (1 + rBD));
    const E = C.clone().lerp(A, rCE / (1 + rCE));
    const F = A.clone().lerp(B, rAF / (1 + rAF));
    this.pointLabels.add({A,B,C,D,E,F});

    const tInt = (E.x - B.x) * (D.z - A.z) - (E.z - B.z) * (D.x - A.x);
    let P = A.clone().add(B).add(C).divideScalar(3);
    if (Math.abs(tInt) > 1e-5) {
      const s =
        ((B.x - A.x) * (E.z - B.z) - (B.z - A.z) * (E.x - B.x)) /
        ((D.x - A.x) * (E.z - B.z) - (D.z - A.z) * (E.x - B.x));
      P = A.clone().lerp(D, s);
    }

    this.addCylinderRod(A, B, 0.06, 0x3b82f6);
    this.addCylinderRod(B, C, 0.06, 0x3b82f6);
    this.addCylinderRod(C, A, 0.06, 0x3b82f6);
    this.addCylinderRod(A, D, 0.045, 0x10b981);
    this.addCylinderRod(B, E, 0.045, 0x10b981);
    this.addCylinderRod(C, F, 0.045, 0x10b981);
    this.addPointSphere(P, 0.16, 0xf59e0b);
    this.makeLabel('P (Đồng quy)', P.clone().add(new THREE.Vector3(0, 0.5, 0)), '#b45309');

    return {
      headline: `(BD/DC)·(CE/EA)·(AF/FB) = ${fmt(rBD)} × ${fmt(rCE)} × ${fmt(rAF)} = 1.00`,
      detail: `Khi tỉ số thứ ba = ${fmt(rAF)}, ba đường thẳng đồng quy chứng minh tích = 1!`,
    };
  }

  // -------------------- 8. FUNCTION 3D --------------------
  private buildFunction3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    if (variant === 'roots_of_unity_3d') {
      const n = Math.max(3, Math.min(12, Math.round(p.n ?? 6)));
      const R = 2.4;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(R, 0.035, 16, 72),
        this.mat(0x94a3b8, 0.65)
      );
      this.contentGroup.add(ring);
      this.addPointSphere(new THREE.Vector3(0, 0, 0), 0.1, 0x0f172a);

      const pts: THREE.Vector3[] = [];
      for (let k = 0; k < n; k++) {
        const th = (2 * Math.PI * k) / n;
        const pt = new THREE.Vector3(R * Math.cos(th), R * Math.sin(th), 0.05);
        pts.push(pt);
        this.addPointSphere(pt, 0.13, k === 1 ? 0xf59e0b : 0x3b82f6);
        this.addCylinderRod(new THREE.Vector3(0, 0, 0), pt, 0.024, 0x6366f1);
        if (k < 6) {
          this.makeLabel(`ω^${k}`, pt.clone().multiplyScalar(1.18), k === 1 ? '#b45309' : '#1d4ed8');
        }
      }
      for (let k = 0; k < n; k++) {
        this.addCylinderRod(pts[k], pts[(k + 1) % n], 0.042, 0x10b981);
      }

      return {
        headline: `Căn bậc ${n} của đơn vị: z^${n} - 1 = 0  |  Σ ω^k = 0  |  Đa giác đều ${n} cạnh`,
        detail: `${n} nghiệm phức ω_k = e^(i·2πk/${n}) chia đều đường tròn đơn vị; trọng tâm trùng gốc tọa độ O.`,
      };
    }

    if (variant === 'pell_hyperbola_3d') {
      const D = Math.round(p.D ?? 2);
      this.addAxes3D(4.2, false);
      // Fundamental solutions for D = 2, 3, 5, 6, 7
      const fundMap: Record<number, [number, number]> = {
        2: [3, 2],
        3: [2, 1],
        5: [9, 4],
        6: [5, 2],
        7: [8, 3],
      };
      const [x1, y1] = fundMap[D] || [3, 2];
      const sc = 0.25;
      // Plot right branch of x^2 - D y^2 = 1 -> x = sqrt(1 + D y^2)
      const pts: THREE.Vector3[] = [];
      for (let i = -40; i <= 40; i++) {
        const y = i * 0.35;
        const x = Math.sqrt(1 + D * y * y);
        if (x * sc <= 4.3 && Math.abs(y * sc) <= 3.6) {
          pts.push(new THREE.Vector3(x * sc, y * sc, 0));
        }
      }
      if (pts.length >= 2) this.addTubeCurve(pts, 0.055, 0x3b82f6);

      // Generate first 3 solutions (x_k, y_k)
      let xk = 1;
      let yk = 0;
      const sols: string[] = [];
      for (let k = 0; k <= 2; k++) {
        sols.push(`(${xk},${yk})`);
        if (xk * sc <= 4.2 && yk * sc <= 3.5) {
          const P = new THREE.Vector3(xk * sc, yk * sc, 0.08);
          this.pointLabels.add({P});
          this.addPointSphere(P, 0.14, k === 1 ? 0x10b981 : 0xf59e0b);
          this.makeLabel(`(${xk},${yk})`, P.clone().add(new THREE.Vector3(0.35, 0.28, 0.1)), '#047857');
        }
        const nx = xk * x1 + D * yk * y1;
        const ny = xk * y1 + yk * x1;
        xk = nx;
        yk = ny;
      }

      return {
        headline: `PT Pell: x² - ${D}y² = 1  |  Nghiệm cơ sở (${x1}, ${y1})  |  Chuỗi: ${sols.join(' → ')}`,
        detail: `Mọi nghiệm nguyên dương đều sinh bởi (x_k + y_k√${D}) = (${x1} + ${y1}√${D})^k nằm trên nhánh Hyperbol!`,
      };
    }

    this.addAxes3D(4.4, variant === 'solid_revolution' || variant === 'complex_spiral');

    const sampleCurve = (fn: (x: number) => number, xMin: number, xMax: number, col: number, rad = 0.065) => {
      const pts: THREE.Vector3[] = [];
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const x = xMin + ((xMax - xMin) * i) / steps;
        const y = fn(x);
        if (!Number.isFinite(y) || Math.abs(y) > 4.6) {
          if (pts.length >= 2) this.addTubeCurve(pts, rad, col);
          pts.length = 0;
          continue;
        }
        pts.push(new THREE.Vector3(x, y, 0));
      }
      if (pts.length >= 2) this.addTubeCurve(pts, rad, col);
    };

    if (variant === 'linear_prog_2d') {
      // Feasible convex polygon: x >= 0, y >= 0, x + 2y <= 8, 2x + y <= 10
      // Vertices: O(0,0), A(5,0), B(4,2), C(0,4)
      const c1 = p.c1 ?? 3;
      const c2 = p.c2 ?? 2;
      const levelPct = Math.max(0, Math.min(100, p.levelPct ?? 100)) / 100;
      const sc = 0.62;
      const ox = -1.8;
      const oy = -1.5;
      const toV = (x: number, y: number, z = 0) => new THREE.Vector3(ox + x * sc, oy + y * sc, z);

      const verts: Array<{ name: string; x: number; y: number }> = [
        { name: 'O(0;0)', x: 0, y: 0 },
        { name: 'A(5;0)', x: 5, y: 0 },
        { name: 'B(4;2)', x: 4, y: 2 },
        { name: 'C(0;4)', x: 0, y: 4 },
      ];
      const sh = new THREE.Shape();
      verts.forEach((v, idx) => {
        const pt = toV(v.x, v.y);
        if (idx === 0) sh.moveTo(pt.x, pt.y);
        else sh.lineTo(pt.x, pt.y);
      });
      sh.closePath();
      this.contentGroup.add(
        new THREE.Mesh(
          new THREE.ShapeGeometry(sh),
          new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
        )
      );

      // Constraint boundary lines
      this.addCylinderRod(toV(0, 4), toV(8, 0), 0.04, 0x3b82f6);
      this.addCylinderRod(toV(0, 5.5), toV(5, 0), 0.04, 0x6366f1);
      for (let i = 0; i < verts.length; i++) {
        const v1 = verts[i];
        const v2 = verts[(i + 1) % verts.length];
        this.addCylinderRod(toV(v1.x, v1.y, 0.02), toV(v2.x, v2.y, 0.02), 0.055, 0x059669);
      }

      let bestV = verts[0];
      let maxF = -1e9;
      for (const v of verts) {
        const val = c1 * v.x + c2 * v.y;
        if (val > maxF) {
          maxF = val;
          bestV = v;
        }
      }
      const curF = maxF * levelPct;
      // Draw objective line c1*x + c2*y = curF
      const lPts: THREE.Vector3[] = [];
      for (let x = -0.5; x <= 6.2; x += 0.2) {
        const y = Math.abs(c2) > 1e-3 ? (curF - c1 * x) / c2 : 0;
        if (y >= -0.6 && y <= 5.4) lPts.push(toV(x, y, 0.05));
      }
      if (lPts.length >= 2) this.addTubeCurve(lPts, 0.055, 0xf59e0b);

      verts.forEach((v) => {
        const isBest = v === bestV;
        const pt = toV(v.x, v.y, 0.06);
        this.addPointSphere(pt, isBest ? 0.16 : 0.11, isBest ? 0xef4444 : 0x059669);
        this.makeLabel(`${v.name}`, pt.clone().add(new THREE.Vector3(0.35, 0.28, 0.05)), isBest ? '#dc2626' : '#047857', 'rgba(255,255,255,0.88)', 0.7);
      });

      return {
        headline: `F = ${fmt(c1, 1)}x + ${fmt(c2, 1)}y = ${fmt(curF, 2)}   |   Max F = ${fmt(maxF, 2)} tại ${bestV.name}`,
        detail: `Trượt đường mức vàng F = c₁x + c₂y qua miền đa giác nghiệm xanh lá: giá trị cực đại luôn đạt tại một ĐỈNH đa giác!`,
        specialState:
          levelPct >= 0.98
            ? { kind: 'optimal', badge: `ĐẠT CỰC ĐẠI TẠI ${bestV.name}`, message: `Đường mức chạm đỉnh ${bestV.name} ⇒ F_max = ${fmt(maxF, 2)}!` }
            : undefined,
      };
    }

    if (variant === 'system_2d') {
      const a1 = p.a1 ?? 1;
      const b1 = Math.abs(p.b1 ?? 1) < 0.2 ? 1 : (p.b1 ?? 1);
      const c1 = p.c1 ?? 3;
      const a2 = p.a2 ?? 1;
      const b2 = Math.abs(p.b2 ?? -1) < 0.2 ? -1 : (p.b2 ?? -1);
      const c2 = p.c2 ?? 1;

      sampleCurve((x) => (c1 - a1 * x) / b1, -4, 4, 0x3b82f6);
      sampleCurve((x) => (c2 - a2 * x) / b2, -4, 4, 0x10b981);
      const D = a1 * b2 - a2 * b1;
      if (Math.abs(D) > 1e-5) {
        const x = (c1 * b2 - c2 * b1) / D;
        const y = (a1 * c2 - a2 * c1) / D;
        this.addPointSphere(new THREE.Vector3(x, y, 0), 0.16, 0xf59e0b);
        this.makeLabel(`M(${fmt(x)}; ${fmt(y)})`, new THREE.Vector3(x + 0.4, y + 0.5, 0), '#b45309');
        return {
          headline: `D = ${D} ≠ 0   =>   Nghiệm duy nhất (${fmt(x)}; ${fmt(y)})`,
          detail: `Hai đường thẳng cắt nhau tại giao điểm vàng M(${fmt(x)}; ${fmt(y)}).`,
        };
      }
      return {
        headline: `D = 0 (Hai đường song song hoặc trùng nhau)`,
        detail: `Thay đổi hệ số sao cho a1·b2 - a2·b1 ≠ 0 để có nghiệm duy nhất.`,
      };
    }

    if (variant === 'function_graphs_4_types') {
      const mode = Math.max(0, Math.min(3, Math.round(p.mode ?? 0)));
      const pVal = p.p ?? -3;
      const qVal = p.q ?? 0;

      if (mode === 0) {
        // Cubic: y = x^3 + p*x + q (scaled vertically for clear framing)
        const ySc = 0.42;
        const fn = (x: number) => (x * x * x + pVal * x + qVal) * ySc;
        sampleCurve(fn, -3.4, 3.4, 0x3b82f6, 0.07);
        const Ipt = new THREE.Vector3(0, qVal * ySc, 0.06);
        this.pointLabels.add({I:Ipt});
        this.addPointSphere(Ipt, 0.13, 0x8b5cf6);
        this.makeLabel(`I(0; ${fmt(qVal)})`, Ipt.clone().add(new THREE.Vector3(0.55, 0.3, 0)), '#6d28d9');

        const disc = 4 * pVal * pVal * pVal + 27 * qVal * qVal;
        if (pVal < -0.05) {
          const xe = Math.sqrt(-pVal / 3);
          const y1 = (-xe) ** 3 + pVal * -xe + qVal;
          const y2 = xe ** 3 + pVal * xe + qVal;
          const P1 = new THREE.Vector3(-xe, y1 * ySc, 0.08);
          const P2 = new THREE.Vector3(xe, y2 * ySc, 0.08);
          this.pointLabels.add({P1,P2});
          this.addPointSphere(P1, 0.14, 0x10b981);
          this.addPointSphere(P2, 0.14, 0xf59e0b);
          // Line through 2 extrema: y = (2/3) p x + q
          sampleCurve((x) => ((2 / 3) * pVal * x + qVal) * ySc, -3.2, 3.2, 0xf59e0b, 0.032);
          this.makeLabel(`CĐ`, P1.clone().add(new THREE.Vector3(-0.35, 0.35, 0)), '#047857');
          this.makeLabel(`CT`, P2.clone().add(new THREE.Vector3(0.35, -0.35, 0)), '#b45309');
        }
        const rootsDesc = disc < -0.5 ? '3 nghiệm phân biệt' : Math.abs(disc) <= 0.5 ? '2 nghiệm (tiếp xúc Ox)' : '1 nghiệm thực';
        return {
          headline: `Bậc 3: y = x³ + (${fmt(pVal)})x + (${fmt(qVal)})  |  ${rootsDesc}`,
          detail: pVal < 0
            ? `2 cực trị x = ±${fmt(Math.sqrt(-pVal / 3))}  |  Đường qua 2 cực trị (vàng): y = ${fmt((2 / 3) * pVal)}x + ${fmt(qVal)}  |  Tâm uốn I(0; ${fmt(qVal)}).`
            : `p ≥ 0 ⇒ y' = 3x² + p ≥ 0: hàm đồng biến trên toàn ℝ (không có cực trị).`,
          specialState: Math.abs(disc) <= 0.65 && pVal < 0
            ? { kind: 'tangent', badge: 'TIẾP XÚC OX · NGHIỆM KÉP', message: `4p³ + 27q² = ${fmt(disc)} ≈ 0: cực trị chạm trục hoành tạo nghiệm kép.` }
            : undefined,
        };
      }

      if (mode === 1) {
        // Quartic biquadratic: y = 0.25 x^4 + 0.5 p x^2 + q (a = 0.25, b = 0.5 p)
        const a = 0.25;
        const b = 0.5 * pVal;
        const ySc = 0.65;
        const fn = (x: number) => (a * x * x * x * x + b * x * x + qVal) * ySc;
        sampleCurve(fn, -3.3, 3.3, 0x3b82f6, 0.07);
        const A = new THREE.Vector3(0, qVal * ySc, 0.08);
        this.addPointSphere(A, 0.14, 0x8b5cf6);
        this.makeLabel(`A(0;${fmt(qVal)})`, A.clone().add(new THREE.Vector3(0.55, 0.3, 0)), '#6d28d9');

        if (b < -0.05) {
          const xb = Math.sqrt(-b / (2 * a));
          const yb = qVal - (b * b) / (4 * a);
          const B = new THREE.Vector3(-xb, yb * ySc, 0.08);
          const C = new THREE.Vector3(xb, yb * ySc, 0.08);
          this.pointLabels.add({A,B,C});
          this.addPointSphere(B, 0.14, 0x10b981);
          this.addPointSphere(C, 0.14, 0x10b981);
          this.addCylinderRod(A, B, 0.036, 0xf59e0b);
          this.addCylinderRod(A, C, 0.036, 0xf59e0b);
          this.addCylinderRod(B, C, 0.036, 0xf59e0b);
          const shape = new THREE.Shape([new THREE.Vector2(A.x, A.y), new THREE.Vector2(B.x, B.y), new THREE.Vector2(C.x, C.y)]);
          const triMesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), this.mat(0xf59e0b, 0.22));
          triMesh.position.z = 0.02;
          this.contentGroup.add(triMesh);
          const rightVal = 8 * a + b * b * b;
          const eqVal = 24 * a + b * b * b;
          const areaABC = Math.sqrt(-Math.pow(b, 5) / (32 * Math.pow(a, 3)));
          const isRight = Math.abs(rightVal) < 0.35;
          const isEq = Math.abs(eqVal) < 0.55;
          return {
            headline: `Trùng phương: y = 0.25x⁴ + (${fmt(b)})x² + ${fmt(qVal)}  |  3 cực trị  |  S_ABC = ${fmt(areaABC)}`,
            detail: `ab < 0 tạo ΔABC cân tại A (8a + b³ = ${fmt(rightVal)}; 24a + b³ = ${fmt(eqVal)}).`,
            specialState: isRight
              ? { kind: 'optimal', badge: 'TAM GIÁC CỰC TRỊ VUÔNG CÂN', message: '8a + b³ ≈ 0: ba điểm cực trị A, B, C tạo tam giác vuông cân tại A!' }
              : isEq
              ? { kind: 'equality', badge: 'TAM GIÁC CỰC TRỊ ĐỀU', message: '24a + b³ ≈ 0: ba điểm cực trị A, B, C tạo tam giác đều!' }
              : undefined,
          };
        }
        return {
          headline: `Trùng phương: y = 0.25x⁴ + (${fmt(b)})x² + ${fmt(qVal)}  |  Chỉ có 1 cực trị A(0; ${fmt(qVal)})`,
          detail: `Khi a·b ≥ 0 hàm chỉ có duy nhất 1 cực tiểu trên trục tung Oy.`,
        };
      }

      if (mode === 2) {
        // Rational 1/1: y = (p*x + q) / (x - 1)
        const fn = (x: number) => (pVal * x + qVal) / (x - 1);
        sampleCurve(fn, -3.8, 0.72, 0x3b82f6, 0.068);
        sampleCurve(fn, 1.28, 4.0, 0x3b82f6, 0.068);
        // Vertical asymptote x = 1 and horizontal asymptote y = pVal
        this.addCylinderRod(new THREE.Vector3(1, -3.8, 0), new THREE.Vector3(1, 3.8, 0), 0.028, 0xef4444);
        this.addCylinderRod(new THREE.Vector3(-3.8, pVal, 0), new THREE.Vector3(4.0, pVal, 0), 0.028, 0x10b981);
        const Ipt = new THREE.Vector3(1, pVal, 0.08);
        this.pointLabels.add({I:Ipt});
        this.addPointSphere(Ipt, 0.14, 0xf59e0b);
        this.makeLabel(`TCĐ x=1`, new THREE.Vector3(1.55, 3.2, 0), '#dc2626');
        this.makeLabel(`TCN y=${fmt(pVal)}`, new THREE.Vector3(-2.6, pVal + 0.38, 0), '#047857');
        this.makeLabel(`Tâm I(1;${fmt(pVal)})`, Ipt.clone().add(new THREE.Vector3(0.7, 0.38, 0)), '#b45309');
        const numDeriv = -pVal - qVal;
        return {
          headline: `Nhất biến: y = (${fmt(pVal)}x + ${fmt(qVal)}) / (x - 1)  |  y' = ${fmt(numDeriv)} / (x-1)²`,
          detail: `TCĐ x = 1 (đỏ), TCN y = ${fmt(pVal)} (xanh lá), tâm đối xứng I(1; ${fmt(pVal)}). Hàm ${numDeriv > 0 ? 'đồng biến' : numDeriv < 0 ? 'nghịch biến' : 'suy biến thành hằng'} trên từng khoảng.`,
        };
      }

      // mode === 3: Rational 2/1 with oblique asymptote: y = 0.5x + p + q/(x - 1)
      const qSafe = Math.abs(qVal) < 0.25 ? 1.2 : qVal;
      const fn = (x: number) => 0.5 * x + pVal * 0.4 + qSafe / (x - 1);
      sampleCurve(fn, -3.8, 0.68, 0x3b82f6, 0.068);
      sampleCurve(fn, 1.32, 4.0, 0x3b82f6, 0.068);
      this.addCylinderRod(new THREE.Vector3(1, -3.8, 0), new THREE.Vector3(1, 3.8, 0), 0.028, 0xef4444);
      const yInt = pVal * 0.4;
      sampleCurve((x) => 0.5 * x + yInt, -3.8, 4.0, 0x10b981, 0.032);
      const Ipt = new THREE.Vector3(1, 0.5 + yInt, 0.08);
      this.pointLabels.add({I:Ipt});
      this.addPointSphere(Ipt, 0.14, 0xf59e0b);
      this.makeLabel(`TCX y=0.5x+${fmt(yInt)}`, new THREE.Vector3(-2.1, -1.0 + yInt + 0.5, 0), '#047857');
      this.makeLabel(`I(1; ${fmt(0.5 + yInt)})`, Ipt.clone().add(new THREE.Vector3(0.65, 0.38, 0)), '#b45309');
      return {
        headline: `Bậc 2/Bậc 1: y = 0.5x + ${fmt(yInt)} + ${fmt(qSafe)}/(x-1)  |  TCX y = 0.5x + ${fmt(yInt)}`,
        detail: `Đồ thị nhận x = 1 làm TCĐ (đỏ), y = 0.5x + ${fmt(yInt)} làm Tiệm cận xiên (xanh lá) và tâm đối xứng I(1; ${fmt(0.5 + yInt)}).`,
      };
    }

    if (variant === 'entropy_normal_lab') {
      const mode = Math.max(0, Math.min(1, Math.round(p.mode ?? 0)));
      if (mode === 0) {
        // Binary Shannon Entropy H_b(p) = -p log2(p) - (1-p) log2(1-p)
        const pProb = Math.max(0.02, Math.min(0.98, p.pProb ?? 0.5));
        const H = (x: number) => -(x * Math.log2(x) + (1 - x) * Math.log2(1 - x));
        const toX = (prob: number) => -3.0 + prob * 6.0;
        const toY = (hVal: number) => -1.2 + hVal * 3.6;

        const pts: THREE.Vector3[] = [];
        for (let i = 1; i <= 99; i++) {
          const pr = i / 100;
          pts.push(new THREE.Vector3(toX(pr), toY(H(pr)), 0));
        }
        this.addTubeCurve(pts, 0.075, 0x3b82f6);
        // Baseline y = 0 (at -1.2) and max line H = 1 bit (at 2.4)
        this.addCylinderRod(new THREE.Vector3(-3.0, -1.2, 0), new THREE.Vector3(3.0, -1.2, 0), 0.028, 0x64748b);
        this.addCylinderRod(new THREE.Vector3(-3.0, 2.4, 0), new THREE.Vector3(3.0, 2.4, 0), 0.022, 0x10b981);

        const curH = H(pProb);
        const curPt = new THREE.Vector3(toX(pProb), toY(curH), 0.08);
        this.addCylinderRod(new THREE.Vector3(curPt.x, -1.2, 0), curPt, 0.04, 0xf59e0b);
        this.addPointSphere(curPt, 0.16, 0xf59e0b);
        this.makeLabel(`H(${fmt(pProb)}) = ${fmt(curH, 3)} bit`, curPt.clone().add(new THREE.Vector3(0, 0.48, 0)), '#b45309');
        this.makeLabel(`Max = 1 bit (p=0.5)`, new THREE.Vector3(0, 2.75, 0), '#047857');
        const isMax = Math.abs(pProb - 0.5) <= 0.025;
        return {
          headline: `Entropy nhị phân: H(${fmt(pProb)}) = -p log₂p - (1-p)log₂(1-p) = ${fmt(curH, 3)} bit`,
          detail: `Khi p = 0.5 (phân phối đều), độ bất định đạt đỉnh 1.000 bit; càng lệch về 0 hay 1, Entropy càng giảm về 0.`,
          specialState: isMax
            ? { kind: 'optimal', badge: 'CỰC ĐẠI ENTROPY = 1 BIT', message: 'Phân phối đều p = 0.5 tối đa hóa thông tin bất định H(X) = log₂(2) = 1 bit!' }
            : undefined,
        };
      }

      // mode === 1: Standard Normal distribution Z-score & 68-95-99.7 rule
      const z = Math.max(0.2, Math.min(3.2, p.zScore ?? 1.96));
      const pdf = (x: number) => (1 / Math.sqrt(2 * Math.PI)) * Math.exp(-0.5 * x * x);
      const ySc = 6.2;
      const baseY = -1.4;
      sampleCurve((x) => baseY + pdf(x) * ySc, -3.6, 3.6, 0x3b82f6, 0.072);

      // Shaded bars inside [-z, z]
      const bars = 26;
      const dx = (2 * z) / bars;
      for (let i = 0; i < bars; i++) {
        const xm = -z + (i + 0.5) * dx;
        const h = pdf(xm) * ySc;
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(dx * 0.9, Math.max(0.04, h), 0.18),
          this.mat(0x10b981, 0.42)
        );
        bar.position.set(xm, baseY + h * 0.5, -0.05);
        this.contentGroup.add(bar);
      }
      // Numerical erf approximation (Abramowitz & Stegun) for P(|Z| <= z)
      const tErf = 1 / (1 + 0.3275911 * (z / Math.SQRT2));
      const erfVal =
        1 -
        (((((1.061405429 * tErf - 1.453152027) * tErf + 1.421413741) * tErf - 0.284496736) * tErf +
          0.254829592) *
          tErf *
          Math.exp(-(z * z) / 2));
      const pct = erfVal * 100;
      this.addPointSphere(new THREE.Vector3(-z, baseY + pdf(z) * ySc, 0.08), 0.13, 0xf59e0b);
      this.addPointSphere(new THREE.Vector3(z, baseY + pdf(z) * ySc, 0.08), 0.13, 0xf59e0b);
      this.makeLabel(`P(|Z|≤${fmt(z)}) = ${fmt(pct, 1)}%`, new THREE.Vector3(0, baseY + 1.25, 0.2), '#047857');
      const hitRule = Math.abs(z - 1) < 0.06 || Math.abs(z - 2) < 0.06 || Math.abs(z - 3) < 0.06;
      return {
        headline: `Phân phối Chuẩn N(0,1): P(-${fmt(z)} ≤ Z ≤ ${fmt(z)}) = ${fmt(pct, 2)}%`,
        detail: `Quy tắc kinh điển: ±1σ ≈ 68.3%, ±1.96σ = 95.0%, ±2σ ≈ 95.4%, ±3σ ≈ 99.7%.`,
        specialState: hitRule
          ? { kind: 'equality', badge: `MỐC CHUẨN ±${Math.round(z)}σ`, message: `Đạt đúng mốc quy tắc 68–95–99.7% (${fmt(pct, 1)}%) của phân phối Chuẩn!` }
          : undefined,
      };
    }

    if (variant === 'fourier_epicycles_2d') {
      const terms = Math.max(1, Math.min(13, Math.round(p.terms ?? 5)));
      const phase = ((p.phaseDeg ?? 45) * Math.PI) / 180;
      const cx0 = -2.25;
      const cy0 = 0;
      const ampScale = 1.45;

      // Build rotating epicycles on the left
      let cx = cx0;
      let cy = cy0;
      for (let idx = 0; idx < terms; idx++) {
        const k = 2 * idx + 1;
        const r = (4 / (Math.PI * k)) * ampScale;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(r, 0.018, 10, 48),
          this.mat(idx === 0 ? 0x3b82f6 : 0x94a3b8, idx === 0 ? 0.72 : 0.45)
        );
        ring.position.set(cx, cy, 0);
        this.contentGroup.add(ring);
        const nx = cx + r * Math.cos(k * phase);
        const ny = cy + r * Math.sin(k * phase);
        this.addCylinderRod(new THREE.Vector3(cx, cy, 0.02), new THREE.Vector3(nx, ny, 0.02), 0.026, idx === 0 ? 0x2563eb : 0xf59e0b);
        cx = nx;
        cy = ny;
      }
      const tip = new THREE.Vector3(cx, cy, 0.08);
      this.addPointSphere(tip, 0.12, 0xf59e0b);

      // Wave plot on the right: x in [-0.2, 3.8] corresponds to angle t = phase .. phase + 2*PI
      const xStart = -0.2;
      const xEnd = 3.8;
      const sqPts: THREE.Vector3[] = [];
      const fourierPts: THREE.Vector3[] = [];
      const samples = 110;
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        const x = xStart + (xEnd - xStart) * u;
        const t = phase - u * Math.PI * 2;
        const targetSq = Math.sin(t) >= 0 ? ampScale : -ampScale;
        sqPts.push(new THREE.Vector3(x, targetSq, -0.04));
        let sum = 0;
        for (let idx = 0; idx < terms; idx++) {
          const k = 2 * idx + 1;
          sum += (4 / (Math.PI * k)) * Math.sin(k * t);
        }
        fourierPts.push(new THREE.Vector3(x, sum * ampScale, 0.02));
      }
      this.addTubeCurve(sqPts, 0.022, 0x94a3b8);
      this.addTubeCurve(fourierPts, 0.062, 0x3b82f6);
      // Connecting horizontal ray from epicycle tip to start of wave
      const waveStart = new THREE.Vector3(xStart, cy, 0.06);
      this.addCylinderRod(tip, waveStart, 0.026, 0x10b981);
      this.addPointSphere(waveStart, 0.11, 0x10b981);
      this.makeLabel(`${terms} vòng Epicycle`, new THREE.Vector3(cx0, 2.25, 0), '#1d4ed8');
      this.makeLabel(`Tổng Fourier N = ${terms}`, new THREE.Vector3(1.8, 2.25, 0), '#047857');

      return {
        headline: `Chuỗi Fourier sóng vuông (${terms} họa âm lẻ): f(t) = (4/π)·Σ sin((2k-1)t)/(2k-1)`,
        detail: `Các vòng tròn quay nối tiếp (Epicycle) tổng hợp sóng Sin thành sóng vuông mục tiêu (xám); tăng N để thấy hội tụ!`,
        specialState: terms >= 10
          ? { kind: 'complete', badge: 'HỘI TỤ CHUỖI FOURIER', message: `Với ${terms} họa âm, tổng chuỗi Fourier đã áp sát hình dạng sóng vuông (hiện tượng Gibbs ở mép nhảy)!` }
          : undefined,
      };
    }

    if (variant === 'linear') {
      const a = p.a ?? 1.5;
      const b = p.b ?? 0;
      const x0 = p.x0 ?? 2;
      const fn = (x: number) => a * x + b;
      sampleCurve(fn, -3.8, 3.8, 0x3b82f6);
      const y0 = fn(x0);
      this.addPointSphere(new THREE.Vector3(x0, y0, 0), 0.14, 0xf59e0b);
      this.makeLabel(`M(${fmt(x0)}; ${fmt(y0)})`, new THREE.Vector3(x0 + 0.4, y0 + 0.5, 0), '#b45309');
      return {
        headline: `y = ${fmt(a)}x + (${fmt(b)})   |   M(${fmt(x0)}; ${fmt(y0)})`,
        detail: b === 0 && x0 !== 0 ? `Tỉ lệ thuận y/x = ${fmt(y0 / x0)}.` : `Hệ số góc a = ${fmt(a)}.`,
      };
    }

    if (variant === 'hyperbola') {
      const a = p.a ?? 4;
      const x0 = Math.max(0.4, p.x0 ?? 2);
      sampleCurve((x) => a / x, -4.0, -0.35, 0x3b82f6);
      sampleCurve((x) => a / x, 0.35, 4.0, 0x3b82f6);
      const y0 = a / x0;
      const rect = new THREE.Mesh(
        new THREE.BoxGeometry(x0, Math.min(4.2, y0), 0.18),
        this.mat(0xf59e0b, 0.45)
      );
      rect.position.set(x0 * 0.5, Math.min(4.2, y0) * 0.5, 0);
      this.contentGroup.add(rect);
      this.addPointSphere(new THREE.Vector3(x0, y0, 0), 0.14, 0xf59e0b);
      this.makeLabel(`S = x·y = ${fmt(a)}`, new THREE.Vector3(x0 * 0.5, y0 * 0.5, 0.35), '#b45309');
      return {
        headline: `y = ${fmt(a)} / x   =>   Tại x₀ = ${fmt(x0)}: y₀ = ${fmt(y0)}, x₀·y₀ = ${fmt(a)}`,
        detail: `Diện tích tấm vàng luôn không đổi bằng ${fmt(a)}!`,
      };
    }

    if (variant === 'quadratic' || variant === 'quadratic_sign') {
      const rawA = p.a ?? 1;
      const a = Math.abs(rawA) < 0.05 ? 0.25 : rawA;
      const b = p.b ?? -4;
      const c = p.c ?? 3;
      const fn = (x: number) => a * x * x + b * x + c;
      sampleCurve(fn, -4.0, 4.0, 0x3b82f6);
      if (variant === 'quadratic_sign') {
        for (let i = 0; i < 40; i++) {
          const x1 = -4 + (8 * i) / 40;
          const x2 = -4 + (8 * (i + 1)) / 40;
          const val = fn((x1 + x2) * 0.5);
          this.addCylinderRod(
            new THREE.Vector3(x1, 0, 0.12),
            new THREE.Vector3(x2, 0, 0.12),
            0.09,
            val >= 0 ? 0x10b981 : 0xef4444
          );
        }
      }
      const delta = b * b - 4 * a * c;
      const vx = -b / (2 * a);
      const vy = fn(vx);
      this.addPointSphere(new THREE.Vector3(vx, vy, 0), 0.14, 0x8b5cf6);
      if (delta >= 0) {
        const r1 = (-b - Math.sqrt(delta)) / (2 * a);
        const r2 = (-b + Math.sqrt(delta)) / (2 * a);
        [r1, r2].forEach((r) => {
          if (Math.abs(r) <= 4.3) this.addPointSphere(new THREE.Vector3(r, 0, 0), 0.15, 0xf59e0b);
        });
        return {
          headline: `Δ = ${fmt(delta)}   |   x₁ = ${fmt(Math.min(r1, r2))}, x₂ = ${fmt(Math.max(r1, r2))}`,
          detail: `Đỉnh Parabol I(${fmt(vx)}; ${fmt(vy)}).`,
        };
      }
      return {
        headline: `Δ = ${fmt(delta)} < 0 (Vô nghiệm thực)   |   Đỉnh I(${fmt(vx)}; ${fmt(vy)})`,
        detail: `Tam thức luôn cùng dấu với hệ số a = ${fmt(a)}.`,
      };
    }

    if (variant === 'exp_log') {
      const base = Math.abs((p.base ?? 2) - 1) < 0.1 ? 2 : (p.base ?? 2);
      const x0 = p.x0 ?? 2;
      sampleCurve((x) => Math.pow(base, x), -3.5, 3.5, 0x3b82f6);
      sampleCurve((x) => Math.log(x) / Math.log(base), 0.08, 4.0, 0x10b981);
      sampleCurve((x) => x, -3.5, 3.5, 0xf59e0b, 0.035);
      const yExp = Math.pow(base, x0);
      const yLog = Math.log(x0) / Math.log(base);
      this.addPointSphere(new THREE.Vector3(x0, Math.min(4.2, yExp), 0), 0.14, 0x3b82f6);
      this.addPointSphere(new THREE.Vector3(x0, yLog, 0), 0.14, 0x10b981);
      return {
        headline: `${fmt(base)}^${fmt(x0)} = ${fmt(yExp)}   |   log_${fmt(base)}(${fmt(x0)}) = ${fmt(yLog)}`,
        detail: `Đường xanh dương (mũ) và xanh lá (log) đối xứng nhau qua gương vàng y = x.`,
      };
    }

    if (variant === 'secant_tangent' || variant === 'tangent') {
      const a = Math.abs(p.a ?? 0.5) < 0.05 ? 0.5 : (p.a ?? 0.5);
      const b = p.b ?? 0;
      const c = p.c ?? -1;
      const x0 = p.x0 ?? 1.5;
      const dx = p.dx ?? 0.05;
      const fn = (x: number) => a * x * x + b * x + c;
      const y0 = fn(x0);
      const x1 = x0 + dx;
      const y1 = fn(x1);
      const slope = (y1 - y0) / Math.max(1e-4, dx);
      const trueDeriv = 2 * a * x0 + b;
      sampleCurve(fn, -3.8, 3.8, 0x3b82f6);
      sampleCurve((x) => slope * (x - x0) + y0, -3.8, 3.8, 0xf59e0b, 0.05);
      this.addPointSphere(new THREE.Vector3(x0, y0, 0), 0.15, 0x10b981);
      if (dx > 0.12) {
        this.addPointSphere(new THREE.Vector3(x1, y1, 0), 0.14, 0xef4444);
        this.makeLabel(`N`, new THREE.Vector3(x1 + 0.25, y1 + 0.4, 0), '#dc2626');
      }
      this.makeLabel(`M`, new THREE.Vector3(x0 - 0.25, y0 + 0.4, 0), '#047857');
      return {
        headline: `Hệ số góc MN = ${fmt(slope, 3)}   |   Đạo hàm chuẩn f'(${fmt(x0)}) = ${fmt(trueDeriv, 3)}`,
        detail: dx <= 0.1 ? `Δx ≈ 0: Cát tuyến MN đã chập thành Tiếp tuyến!` : `Đang lấy Δx = ${fmt(dx)}: kéo Δx về 0.05 để thấy cát tuyến hóa tiếp tuyến.`,
      };
    }

    if (variant === 'solid_revolution') {
      const k = p.k ?? 0.35;
      const b = p.b ?? 0.6;
      const x2 = p.x2 ?? 2.5;
      const fn = (x: number) => k * x * x + b;
      sampleCurve(fn, 0, x2, 0xf59e0b, 0.07);

      const pts2d: THREE.Vector2[] = [];
      const steps = 28;
      let vol = 0;
      const dx = x2 / steps;
      pts2d.push(new THREE.Vector2(0, 0));
      for (let i = 0; i <= steps; i++) {
        const x = i * dx;
        const r = Math.max(0.05, fn(x));
        pts2d.push(new THREE.Vector2(r, x));
        if (i < steps) {
          const rm = fn(x + dx * 0.5);
          vol += Math.PI * rm * rm * dx;
        }
      }
      pts2d.push(new THREE.Vector2(0, x2));
      const lathe = new THREE.Mesh(new THREE.LatheGeometry(pts2d, 40), this.mat(0x38bdf8, 0.42));
      lathe.rotation.z = -Math.PI / 2;
      this.contentGroup.add(lathe);
      return {
        headline: `V = π ∫[0 → ${fmt(x2)}] [f(x)]² dx ≈ ${fmt(vol)} đvtt`,
        detail: `Đường cong f(x) = ${fmt(k)}x² + ${fmt(b)} quay 360° quanh trục Ox tạo khối 3D thật.`,
      };
    }

    if (variant === 'complex_spiral') {
      const r = p.r ?? 1;
      const phi = ((p.phiDeg ?? 60) * Math.PI) / 180;
      const nMax = Math.round(p.nMax ?? p.n ?? 6);
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= nMax; k++) {
        const rad = Math.pow(r, k);
        const ang = k * phi;
        const pt = new THREE.Vector3(rad * Math.cos(ang), k * 0.45, rad * Math.sin(ang));
        pts.push(pt);
        this.addPointSphere(pt, 0.13, k === nMax ? 0xf59e0b : 0x3b82f6);
        this.makeLabel(`z^${k}`, pt.clone().add(new THREE.Vector3(0, 0.35, 0)), '#1e3a8a', 'rgba(255,255,255,0.85)', 0.78);
      }
      this.addTubeCurve(pts, 0.05, 0xf59e0b);
      return {
        headline: `z^${nMax} = ${fmt(Math.pow(r, nMax))} · e^(i · ${nMax * (p.phiDeg ?? 60)}°)`,
        detail: `Mỗi bậc tăng thêm xoay góc ${p.phiDeg ?? 60}° và nhân môđun ${fmt(r)}.`,
      };
    }

    if (variant === 'formula_lab_3d') {
      const exprId = Math.round(p.exprId ?? 1);
      const x0 = p.x0 ?? 0.8;
      const merge = Math.max(0, Math.min(100, p.mergePct ?? 50)) / 100;

      // Mode 1: Derivative visualizer (exprId 20..29, 50..59)
      if ((exprId >= 20 && exprId <= 29) || (exprId >= 50 && exprId <= 59)) {
        const derivSpecs: Record<
          number,
          { label: string; dLabel: string; f: (x: number) => number; df: (x: number) => number; xMin: number; xMax: number; scY: number }
        > = {
          20: { label: 'f(x) = x³', dLabel: "f'(x) = 3x²", f: (x) => x * x * x, df: (x) => 3 * x * x, xMin: -2.1, xMax: 2.1, scY: 0.24 },
          21: { label: 'f(x) = √x', dLabel: "f'(x) = 1/(2√x)", f: (x) => Math.sqrt(Math.max(0.02, x)), df: (x) => 1 / (2 * Math.sqrt(Math.max(0.04, x))), xMin: 0.08, xMax: 3.6, scY: 1.4 },
          22: { label: 'f(x) = 1/x', dLabel: "f'(x) = -1/x²", f: (x) => 1 / x, df: (x) => -1 / (x * x), xMin: 0.35, xMax: 3.6, scY: 1.1 },
          23: { label: 'f(x) = sin(x)', dLabel: "f'(x) = cos(x)", f: (x) => Math.sin(x), df: (x) => Math.cos(x), xMin: -3.5, xMax: 3.5, scY: 1.6 },
          24: { label: 'f(x) = cos(x)', dLabel: "f'(x) = -sin(x)", f: (x) => Math.cos(x), df: (x) => -Math.sin(x), xMin: -3.5, xMax: 3.5, scY: 1.6 },
          25: { label: 'f(x) = tan(x)', dLabel: "f'(x) = 1/cos²(x)", f: (x) => Math.tan(x), df: (x) => 1 / (Math.cos(x) * Math.cos(x)), xMin: -1.25, xMax: 1.25, scY: 0.9 },
          26: { label: 'f(x) = eˣ', dLabel: "f'(x) = eˣ", f: (x) => Math.exp(x), df: (x) => Math.exp(x), xMin: -2.6, xMax: 1.45, scY: 0.85 },
          27: { label: 'f(x) = ln(x)', dLabel: "f'(x) = 1/x", f: (x) => Math.log(Math.max(0.05, x)), df: (x) => 1 / Math.max(0.05, x), xMin: 0.15, xMax: 3.6, scY: 1.2 },
          28: { label: 'f(x) = arctan(x)', dLabel: "f'(x) = 1/(1+x²)", f: (x) => Math.atan(x), df: (x) => 1 / (1 + x * x), xMin: -3.5, xMax: 3.5, scY: 1.7 },
          29: { label: 'f(x) = arcsin(x)', dLabel: "f'(x) = 1/√(1-x²)", f: (x) => Math.asin(Math.max(-0.95, Math.min(0.95, x))), df: (x) => 1 / Math.sqrt(Math.max(0.08, 1 - x * x)), xMin: -0.94, xMax: 0.94, scY: 1.5 },
          50: { label: 'f(x) = 2ˣ', dLabel: "f'(x) = 2ˣ·ln(2)", f: (x) => Math.pow(2, x), df: (x) => Math.pow(2, x) * Math.LN2, xMin: -2.6, xMax: 2.0, scY: 0.78 },
          51: { label: 'f(x) = log₂(x)', dLabel: "f'(x) = 1/(x·ln 2)", f: (x) => Math.log(Math.max(0.08, x)) / Math.LN2, df: (x) => 1 / (Math.max(0.08, x) * Math.LN2), xMin: 0.18, xMax: 3.6, scY: 0.95 },
          52: { label: 'f(x) = cot(x)', dLabel: "f'(x) = -1/sin²(x)", f: (x) => 1 / Math.tan(x), df: (x) => -1 / (Math.sin(x) * Math.sin(x)), xMin: 0.35, xMax: 2.8, scY: 0.72 },
          53: { label: 'f(x) = arccos(x)', dLabel: "f'(x) = -1/√(1-x²)", f: (x) => Math.acos(Math.max(-0.95, Math.min(0.95, x))), df: (x) => -1 / Math.sqrt(Math.max(0.08, 1 - x * x)), xMin: -0.94, xMax: 0.94, scY: 1.05 },
          54: { label: 'f(x) = arccot(x)', dLabel: "f'(x) = -1/(1+x²)", f: (x) => Math.PI * 0.5 - Math.atan(x), df: (x) => -1 / (1 + x * x), xMin: -3.2, xMax: 3.2, scY: 1.1 },
          55: { label: 'f(x) = 2 (hằng số)', dLabel: "f'(x) = 0", f: () => 2, df: () => 0, xMin: -3.2, xMax: 3.2, scY: 1.0 },
        };
        const sp = derivSpecs[exprId] || derivSpecs[23];
        const xSafe = Math.max(sp.xMin + 0.08, Math.min(sp.xMax - 0.08, x0));
        sampleCurve((x) => sp.f(x) * sp.scY, sp.xMin, sp.xMax, 0x3b82f6, 0.068);
        sampleCurve((x) => sp.df(x) * sp.scY, sp.xMin, sp.xMax, 0x10b981, 0.052);
        const y0 = sp.f(xSafe);
        const k = sp.df(xSafe);
        const P = new THREE.Vector3(xSafe, y0 * sp.scY, 0);
        this.pointLabels.add({P});
        const dLine = 1.1;
        this.addCylinderRod(
          new THREE.Vector3(xSafe - dLine, (y0 - k * dLine) * sp.scY, 0.06),
          new THREE.Vector3(xSafe + dLine, (y0 + k * dLine) * sp.scY, 0.06),
          0.055,
          0xf59e0b
        );
        this.addPointSphere(P, 0.15, 0xf59e0b);
        this.makeLabel(sp.label, new THREE.Vector3(-2.1, 2.5, 0), '#1d4ed8');
        this.makeLabel(sp.dLabel, new THREE.Vector3(2.0, 2.5, 0), '#047857');
        return {
          headline: `${sp.label}  =>  ${sp.dLabel}   |   Tại x₀=${fmt(xSafe, 2)}: k = ${fmt(k, 3)}`,
          detail: `Đường xanh dương là f(x), đường xanh lá là đạo hàm f'(x), tiếp tuyến vàng tại x₀ có hệ số góc đúng bằng f'(x₀).`,
        };
      }

      // Mode 2: Antiderivative & Integral visualizer (exprId 30..39, 60..69)
      if ((exprId >= 30 && exprId <= 39) || (exprId >= 60 && exprId <= 69)) {
        const erfApprox = (z: number): number => {
          const sign = z < 0 ? -1 : 1;
          const t = 1 / (1 + 0.3275911 * Math.abs(z));
          const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-z * z);
          return sign * y;
        };
        const intSpecs: Record<
          number,
          { label: string; f: (x: number) => number; F: (x: number) => number; a: number; xMax: number; scY: number }
        > = {
          30: { label: '∫ x² dx = x³/3', f: (x) => x * x, F: (x) => (x * x * x) / 3, a: 0, xMax: 2.5, scY: 0.45 },
          31: { label: '∫ (1/x) dx = ln|x|', f: (x) => 1 / Math.max(0.2, x), F: (x) => Math.log(Math.max(0.2, x)), a: 0.5, xMax: 3.4, scY: 1.2 },
          32: { label: '∫ eˣ dx = eˣ', f: (x) => Math.exp(x), F: (x) => Math.exp(x), a: -1.0, xMax: 1.75, scY: 0.45 },
          33: { label: '∫ sin(x) dx = -cos(x)', f: (x) => Math.sin(x), F: (x) => -Math.cos(x), a: 0, xMax: 3.14, scY: 1.6 },
          34: { label: '∫ cos(x) dx = sin(x)', f: (x) => Math.cos(x), F: (x) => Math.sin(x), a: 0, xMax: 3.14, scY: 1.6 },
          35: { label: '∫ dx/(x²+1) = arctan(x)', f: (x) => 1 / (x * x + 1), F: (x) => Math.atan(x), a: 0, xMax: 3.0, scY: 1.7 },
          36: { label: '∫ dx/√(1-x²) = arcsin(x)', f: (x) => 1 / Math.sqrt(Math.max(0.08, 1 - x * x)), F: (x) => Math.asin(Math.max(-0.94, Math.min(0.94, x))), a: 0, xMax: 0.92, scY: 1.2 },
          37: { label: '∫ dx/cos²(x) = tan(x)', f: (x) => 1 / (Math.cos(x) * Math.cos(x)), F: (x) => Math.tan(x), a: 0, xMax: 1.15, scY: 0.85 },
          38: { label: '∫ (1/x²) dx = -1/x', f: (x) => 1 / Math.max(0.16, x * x), F: (x) => -1 / Math.max(0.4, x), a: 0.6, xMax: 3.4, scY: 0.9 },
          39: { label: '∫ dx/sin²(x) = -cot(x)', f: (x) => 1 / Math.max(0.12, Math.sin(x) * Math.sin(x)), F: (x) => -1 / Math.tan(x), a: 0.45, xMax: 2.6, scY: 0.7 },
          60: { label: '∫ tan(x) dx = -ln|cos x|', f: (x) => Math.tan(x), F: (x) => -Math.log(Math.max(0.08, Math.abs(Math.cos(x)))), a: 0, xMax: 1.2, scY: 1.0 },
          61: { label: '∫ cot(x) dx = ln|sin x|', f: (x) => 1 / Math.tan(x), F: (x) => Math.log(Math.max(0.08, Math.abs(Math.sin(x)))), a: 0.4, xMax: 2.6, scY: 1.0 },
          62: { label: '∫ 2ˣ dx = 2ˣ / ln(2)', f: (x) => Math.pow(2, x), F: (x) => Math.pow(2, x) / Math.LN2, a: -1.0, xMax: 2.1, scY: 0.45 },
          63: { label: '∫ e^(-x²) dx → √π/2 ≈ 0.886', f: (x) => Math.exp(-x * x), F: (x) => 0.5 * Math.sqrt(Math.PI) * erfApprox(x), a: 0, xMax: 2.8, scY: 2.2 },
          64: { label: '∫ dx/(x²-1) = ½ ln|(x-1)/(x+1)|', f: (x) => 1 / Math.max(0.2, x * x - 1), F: (x) => 0.5 * Math.log(Math.abs((x - 1) / (x + 1))), a: 1.35, xMax: 3.5, scY: 1.1 },
          65: { label: '∫ √(4-x²) dx (diện tích cung tròn)', f: (x) => Math.sqrt(Math.max(0, 4 - x * x)), F: (x) => 0.5 * x * Math.sqrt(Math.max(0, 4 - x * x)) + 2 * Math.asin(Math.max(-1, Math.min(1, x * 0.5))), a: 0, xMax: 1.98, scY: 0.85 },
          66: { label: '∫ k dx = k·x + C (k = 1.5)', f: () => 1.5, F: (x) => 1.5 * x, a: 0, xMax: 2.6, scY: 0.9 },
          67: { label: '∫ dx/sin(x) = ln|tan(x/2)| + C', f: (x) => 1 / Math.max(0.18, Math.sin(x)), F: (x) => Math.log(Math.max(0.08, Math.abs(Math.tan(x * 0.5)))), a: 0.5, xMax: 2.6, scY: 0.85 },
          68: { label: '∫ dx/cos(x) = ln|tan(x/2 + π/4)| + C', f: (x) => 1 / Math.max(0.18, Math.cos(x)), F: (x) => Math.log(Math.max(0.08, Math.abs(Math.tan(x * 0.5 + Math.PI / 4)))), a: -0.9, xMax: 1.15, scY: 0.85 },
        };
        const sp = intSpecs[exprId] || intSpecs[30];
        const b = Math.max(sp.a + 0.15, Math.min(sp.xMax, x0 <= sp.a ? (sp.a + sp.xMax) * 0.65 : x0));
        sampleCurve((x) => sp.f(x) * sp.scY, sp.a - 0.3, sp.xMax, 0x3b82f6, 0.065);
        sampleCurve((x) => sp.F(x) * sp.scY, sp.a - 0.3, sp.xMax, 0xf59e0b, 0.055);
        const N = 16;
        const dx = (b - sp.a) / N;
        for (let i = 0; i < N; i++) {
          const xm = sp.a + (i + 0.5) * dx;
          const ym = sp.f(xm) * sp.scY;
          const bh = Math.max(0.04, Math.min(4.2, Math.abs(ym)));
          const bar = new THREE.Mesh(
            new THREE.BoxGeometry(dx * 0.88, bh, 0.28),
            this.mat(ym >= 0 ? 0x10b981 : 0xef4444, 0.55)
          );
          bar.position.set(xm, ym >= 0 ? bh * 0.5 : -bh * 0.5, 0);
          this.contentGroup.add(bar);
        }
        const area = sp.F(b) - sp.F(sp.a);
        this.makeLabel(sp.label, new THREE.Vector3(0, 2.9, 0), '#b45309');
        return {
          headline: `${sp.label}   |   ∫[${fmt(sp.a, 1)} → ${fmt(b, 2)}] = F(b) - F(a) ≈ ${fmt(area, 3)}`,
          detail: `Diện tích các thanh xanh lá dưới f(x) bằng đúng độ tăng của đường nguyên hàm vàng F(x)!`,
        };
      }

      // Mode 0: Identity LHS(x) === RHS(x) 3D Wave Overlay Comparator (exprId 1..17)
      const idSpecs: Record<
        number,
        { title: string; lhs: (x: number) => number; rhs: (x: number) => number; xMin: number; xMax: number; scY: number }
      > = {
        1: { title: 'sin(3x) ≡ 3sin(x) - 4sin³(x)', lhs: (x) => Math.sin(3 * x), rhs: (x) => 3 * Math.sin(x) - 4 * Math.pow(Math.sin(x), 3), xMin: -3.2, xMax: 3.2, scY: 1.6 },
        2: { title: 'cos(3x) ≡ 4cos³(x) - 3cos(x)', lhs: (x) => Math.cos(3 * x), rhs: (x) => 4 * Math.pow(Math.cos(x), 3) - 3 * Math.cos(x), xMin: -3.2, xMax: 3.2, scY: 1.6 },
        3: { title: 'sin³(x) ≡ (3sin x - sin 3x)/4', lhs: (x) => Math.pow(Math.sin(x), 3), rhs: (x) => (3 * Math.sin(x) - Math.sin(3 * x)) / 4, xMin: -3.2, xMax: 3.2, scY: 1.7 },
        4: { title: 'cos³(x) ≡ (3cos x + cos 3x)/4', lhs: (x) => Math.pow(Math.cos(x), 3), rhs: (x) => (3 * Math.cos(x) + Math.cos(3 * x)) / 4, xMin: -3.2, xMax: 3.2, scY: 1.7 },
        5: { title: 'sin⁴(x)+cos⁴(x) ≡ (3+cos 4x)/4', lhs: (x) => Math.pow(Math.sin(x), 4) + Math.pow(Math.cos(x), 4), rhs: (x) => (3 + Math.cos(4 * x)) / 4, xMin: -3.2, xMax: 3.2, scY: 1.9 },
        6: { title: 'sin⁶(x)+cos⁶(x) ≡ (5+3cos 4x)/8', lhs: (x) => Math.pow(Math.sin(x), 6) + Math.pow(Math.cos(x), 6), rhs: (x) => (5 + 3 * Math.cos(4 * x)) / 8, xMin: -3.2, xMax: 3.2, scY: 1.9 },
        7: { title: 'cos(x)cos(0.7) ≡ ½[cos(x-0.7)+cos(x+0.7)]', lhs: (x) => Math.cos(x) * Math.cos(0.7), rhs: (x) => 0.5 * (Math.cos(x - 0.7) + Math.cos(x + 0.7)), xMin: -3.2, xMax: 3.2, scY: 1.8 },
        8: { title: 'sin(x)+sin(0.8) ≡ 2sin((x+0.8)/2)cos((x-0.8)/2)', lhs: (x) => Math.sin(x) + Math.sin(0.8), rhs: (x) => 2 * Math.sin((x + 0.8) / 2) * Math.cos((x - 0.8) / 2), xMin: -3.2, xMax: 3.2, scY: 1.2 },
        9: { title: 'sin(x)+cos(x) ≡ √2·sin(x + π/4)', lhs: (x) => Math.sin(x) + Math.cos(x), rhs: (x) => Math.SQRT2 * Math.sin(x + Math.PI / 4), xMin: -3.2, xMax: 3.2, scY: 1.3 },
        10: { title: '1 + tan²(x) ≡ 1 / cos²(x)', lhs: (x) => 1 + Math.tan(x) * Math.tan(x), rhs: (x) => 1 / (Math.cos(x) * Math.cos(x)), xMin: -1.15, xMax: 1.15, scY: 0.75 },
        11: { title: 'cos(2x) ≡ 2cos²(x) - 1', lhs: (x) => Math.cos(2 * x), rhs: (x) => 2 * Math.cos(x) * Math.cos(x) - 1, xMin: -3.2, xMax: 3.2, scY: 1.6 },
        12: { title: 'cos²(x) ≡ (1 + cos 2x)/2', lhs: (x) => Math.cos(x) * Math.cos(x), rhs: (x) => (1 + Math.cos(2 * x)) / 2, xMin: -3.2, xMax: 3.2, scY: 1.8 },
        13: { title: 'sin(x) ≡ 2t/(1+t²) với t=tan(x/2)', lhs: (x) => Math.sin(x), rhs: (x) => { const t = Math.tan(x * 0.5); return (2 * t) / (1 + t * t); }, xMin: -2.6, xMax: 2.6, scY: 1.6 },
        14: { title: 'ln(2x) ≡ ln(2) + ln(x)', lhs: (x) => Math.log(2 * Math.max(0.1, x)), rhs: (x) => Math.LN2 + Math.log(Math.max(0.1, x)), xMin: 0.15, xMax: 3.5, scY: 1.2 },
        15: { title: 'eˣ ≈ 1 + x + x²/2 + x³/6 (Maclaurin)', lhs: (x) => Math.exp(x), rhs: (x) => 1 + x + (x * x) / 2 + (x * x * x) / 6, xMin: -2.2, xMax: 1.4, scY: 0.9 },
        16: { title: 'cos(x) ≈ 1 - x²/2 + x⁴/24 (Maclaurin)', lhs: (x) => Math.cos(x), rhs: (x) => 1 - (x * x) / 2 + Math.pow(x, 4) / 24, xMin: -2.4, xMax: 2.4, scY: 1.6 },
        17: { title: 'ln(1+x) ≈ x - x²/2 + x³/3 (Maclaurin)', lhs: (x) => Math.log(1 + Math.max(-0.85, x)), rhs: (x) => x - (x * x) / 2 + (x * x * x) / 3, xMin: -0.75, xMax: 1.25, scY: 1.8 },
        18: { title: 'sin(x)sin(0.7) ≡ ½[cos(x-0.7)-cos(x+0.7)]', lhs: (x) => Math.sin(x) * Math.sin(0.7), rhs: (x) => 0.5 * (Math.cos(x - 0.7) - Math.cos(x + 0.7)), xMin: -3.2, xMax: 3.2, scY: 1.8 },
        19: { title: 'sin(x)cos(0.7) ≡ ½[sin(x-0.7)+sin(x+0.7)]', lhs: (x) => Math.sin(x) * Math.cos(0.7), rhs: (x) => 0.5 * (Math.sin(x - 0.7) + Math.sin(x + 0.7)), xMin: -3.2, xMax: 3.2, scY: 1.8 },
        101: { title: '1 + cot²(x) ≡ 1 / sin²(x)', lhs: (x) => 1 + 1 / (Math.tan(x) * Math.tan(x)), rhs: (x) => 1 / (Math.sin(x) * Math.sin(x)), xMin: 0.45, xMax: 2.7, scY: 0.7 },
        102: { title: 'cos(x)+cos(0.8) ≡ 2cos((x+0.8)/2)cos((x-0.8)/2)', lhs: (x) => Math.cos(x) + Math.cos(0.8), rhs: (x) => 2 * Math.cos((x + 0.8) / 2) * Math.cos((x - 0.8) / 2), xMin: -3.2, xMax: 3.2, scY: 1.2 },
        103: { title: 'sin(x)-sin(0.8) ≡ 2cos((x+0.8)/2)sin((x-0.8)/2)', lhs: (x) => Math.sin(x) - Math.sin(0.8), rhs: (x) => 2 * Math.cos((x + 0.8) / 2) * Math.sin((x - 0.8) / 2), xMin: -3.2, xMax: 3.2, scY: 1.2 },
        104: { title: 'ln(x/2) ≡ ln(x) - ln(2)', lhs: (x) => Math.log(Math.max(0.1, x) / 2), rhs: (x) => Math.log(Math.max(0.1, x)) - Math.LN2, xMin: 0.2, xMax: 3.5, scY: 1.2 },
        105: { title: 'ln(x²) ≡ 2·ln(x) (x > 0)', lhs: (x) => Math.log(Math.max(0.1, x) * Math.max(0.1, x)), rhs: (x) => 2 * Math.log(Math.max(0.1, x)), xMin: 0.25, xMax: 3.5, scY: 0.95 },
        106: { title: 'log₂(x) ≡ ln(x) / ln(2) (Đổi cơ số)', lhs: (x) => Math.log2(Math.max(0.1, x)), rhs: (x) => Math.log(Math.max(0.1, x)) / Math.LN2, xMin: 0.2, xMax: 3.5, scY: 1.0 },
        107: { title: 'cos(2x) ≡ 1 - 2sin²(x)', lhs: (x) => Math.cos(2 * x), rhs: (x) => 1 - 2 * Math.sin(x) * Math.sin(x), xMin: -3.2, xMax: 3.2, scY: 1.6 },
        108: { title: 'cos(2x) ≡ cos²(x) - sin²(x)', lhs: (x) => Math.cos(2 * x), rhs: (x) => Math.cos(x) * Math.cos(x) - Math.sin(x) * Math.sin(x), xMin: -3.2, xMax: 3.2, scY: 1.6 },
        109: { title: 'x⁴ - 1 ≡ (x - 1)(x + 1)(x² + 1)', lhs: (x) => Math.pow(x, 4) - 1, rhs: (x) => (x - 1) * (x + 1) * (x * x + 1), xMin: -1.65, xMax: 1.65, scY: 0.52 },
        110: { title: 'Sophie Germain: x⁴ + 4 ≡ (x² - 2x + 2)(x² + 2x + 2)', lhs: (x) => Math.pow(x, 4) + 4, rhs: (x) => (x * x - 2 * x + 2) * (x * x + 2 * x + 2), xMin: -1.6, xMax: 1.6, scY: 0.34 },
        111: { title: 'x⁴ + x² + 1 ≡ (x² - x + 1)(x² + x + 1)', lhs: (x) => Math.pow(x, 4) + x * x + 1, rhs: (x) => (x * x - x + 1) * (x * x + x + 1), xMin: -1.6, xMax: 1.6, scY: 0.38 },
        112: { title: 'tan(2x) ≡ 2tan(x) / (1 - tan²(x))', lhs: (x) => Math.tan(2 * x), rhs: (x) => (2 * Math.tan(x)) / (1 - Math.tan(x) * Math.tan(x)), xMin: -0.62, xMax: 0.62, scY: 0.8 },
        113: { title: 'cot(2x) ≡ (cot²(x) - 1) / (2cot(x))', lhs: (x) => 1 / Math.tan(2 * x), rhs: (x) => { const c = 1 / Math.tan(x); return (c * c - 1) / (2 * c); }, xMin: 0.28, xMax: 1.32, scY: 0.8 },
        114: { title: 'tan(3x) ≡ (3tan x - tan³ x) / (1 - 3tan² x)', lhs: (x) => Math.tan(3 * x), rhs: (x) => { const t = Math.tan(x); return (3 * t - t * t * t) / (1 - 3 * t * t); }, xMin: -0.44, xMax: 0.44, scY: 0.72 },
        115: { title: 'cos(x) ≡ (1 - t²)/(1 + t²) với t = tan(x/2)', lhs: (x) => Math.cos(x), rhs: (x) => { const t = Math.tan(x * 0.5); return (1 - t * t) / (1 + t * t); }, xMin: -2.6, xMax: 2.6, scY: 1.6 },
        116: { title: 'tan(x) ≡ 2t/(1 - t²) với t = tan(x/2)', lhs: (x) => Math.tan(x), rhs: (x) => { const t = Math.tan(x * 0.5); return (2 * t) / (1 - t * t); }, xMin: -1.12, xMax: 1.12, scY: 0.9 },
        117: { title: 'tan²(x) ≡ (1 - cos 2x)/(1 + cos 2x)', lhs: (x) => Math.tan(x) * Math.tan(x), rhs: (x) => (1 - Math.cos(2 * x)) / (1 + Math.cos(2 * x)), xMin: -1.08, xMax: 1.08, scY: 0.75 },
        118: { title: 'cos(x)-cos(0.8) ≡ -2sin((x+0.8)/2)sin((x-0.8)/2)', lhs: (x) => Math.cos(x) - Math.cos(0.8), rhs: (x) => -2 * Math.sin((x + 0.8) / 2) * Math.sin((x - 0.8) / 2), xMin: -3.2, xMax: 3.2, scY: 1.2 },
        119: { title: 'tan(x)+tan(0.5) ≡ sin(x+0.5)/(cos x·cos 0.5)', lhs: (x) => Math.tan(x) + Math.tan(0.5), rhs: (x) => Math.sin(x + 0.5) / (Math.cos(x) * Math.cos(0.5)), xMin: -1.1, xMax: 1.1, scY: 0.75 },
        120: { title: 'BĐT tiếp tuyến: ln(x) ≤ x - 1 (dấu = tại x = 1)', lhs: (x) => Math.log(Math.max(0.08, x)), rhs: (x) => x - 1, xMin: 0.15, xMax: 3.2, scY: 1.1 },
        121: { title: 'BĐT tiếp tuyến: eˣ ≥ x + 1 (dấu = tại x = 0)', lhs: (x) => Math.exp(x), rhs: (x) => x + 1, xMin: -2.0, xMax: 1.35, scY: 0.9 },
        122: { title: 'Hyperbolic: cosh²(x) - sinh²(x) ≡ 1', lhs: (x) => Math.cosh(x) * Math.cosh(x) - Math.sinh(x) * Math.sinh(x), rhs: () => 1, xMin: -2.2, xMax: 2.2, scY: 1.5 },
        123: { title: 'Chia đôi góc: sin²(x/2) ≡ (1 - cos x)/2', lhs: (x) => Math.sin(x * 0.5) ** 2, rhs: (x) => (1 - Math.cos(x)) * 0.5, xMin: -3.2, xMax: 3.2, scY: 1.9 },
        124: { title: 'Chia đôi góc: cos²(x/2) ≡ (1 + cos x)/2', lhs: (x) => Math.cos(x * 0.5) ** 2, rhs: (x) => (1 + Math.cos(x)) * 0.5, xMin: -3.2, xMax: 3.2, scY: 1.9 },
        125: { title: 'Chia đôi góc: tan(x/2) ≡ (1 - cos x)/sin(x)', lhs: (x) => Math.tan(x * 0.5), rhs: (x) => Math.abs(Math.sin(x)) < 0.02 ? 0 : (1 - Math.cos(x)) / Math.sin(x), xMin: -2.2, xMax: 2.2, scY: 1.0 },
        126: { title: 'tan(x + 0.4) ≡ (tan x + tan 0.4)/(1 - tan x·tan 0.4)', lhs: (x) => Math.tan(x + 0.4), rhs: (x) => (Math.tan(x) + Math.tan(0.4)) / (1 - Math.tan(x) * Math.tan(0.4)), xMin: -0.95, xMax: 0.85, scY: 0.72 },
        127: { title: 'tan(π/4 + x) ≡ (1 + tan x)/(1 - tan x)', lhs: (x) => Math.tan(Math.PI / 4 + x), rhs: (x) => (1 + Math.tan(x)) / (1 - Math.tan(x)), xMin: -0.95, xMax: 0.52, scY: 0.72 },
      };
      const sp = idSpecs[exprId] || idSpecs[1];
      const zSep = (1 - merge) * 1.4;
      const drawZ = (fn: (x: number) => number, zOff: number, col: number) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 72; i++) {
          const x = sp.xMin + ((sp.xMax - sp.xMin) * i) / 72;
          const y = fn(x) * sp.scY;
          if (Number.isFinite(y) && Math.abs(y) <= 4.4) pts.push(new THREE.Vector3(x, y, zOff));
        }
        if (pts.length >= 2) this.addTubeCurve(pts, 0.065, col);
      };
      drawZ(sp.lhs, -zSep * 0.5, 0x3b82f6);
      drawZ(sp.rhs, zSep * 0.5, 0xf59e0b);
      const xSafe = Math.max(sp.xMin + 0.1, Math.min(sp.xMax - 0.1, x0));
      const vL = sp.lhs(xSafe);
      const vR = sp.rhs(xSafe);
      this.addPointSphere(new THREE.Vector3(xSafe, vL * sp.scY, -zSep * 0.5), 0.14, 0x3b82f6);
      this.addPointSphere(new THREE.Vector3(xSafe, vR * sp.scY, zSep * 0.5), 0.14, 0xf59e0b);
      this.pointLabels.add({L:new THREE.Vector3(xSafe,vL*sp.scY,-zSep*.5),R:new THREE.Vector3(xSafe,vR*sp.scY,zSep*.5)});
      this.makeLabel('Vế trái (LHS)', new THREE.Vector3(-2.1, 2.5, -zSep * 0.5), '#1d4ed8');
      this.makeLabel('Vế phải (RHS)', new THREE.Vector3(2.1, 2.5, zSep * 0.5), '#b45309');
      return {
        headline: `${sp.title}   |   x₀=${fmt(xSafe, 2)}: VT=${fmt(vL, 4)}, VP=${fmt(vR, 4)}`,
        detail: `Kéo thanh Chồng khít lên 100% để kiểm chứng 2 dải đường cong 3D nhập làm một trên toàn miền xác định!`,
      };
    }

    if (variant === 'trig_double_wave') {
      const waveMode = Math.round(p.waveMode ?? 0); // 0: sin^2(x) vs (1-cos 2x)/2, 1: sin(2x) vs 2sin x cos x
      const merge = Math.max(0, Math.min(100, p.mergePct ?? 35)) / 100;
      const zSep = (1 - merge) * 1.5;

      const sampleZ = (fn: (x: number) => number, zOff: number, col: number) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 72; i++) {
          const x = -3.6 + (7.2 * i) / 72;
          pts.push(new THREE.Vector3(x, fn(x) * 1.8, zOff));
        }
        this.addTubeCurve(pts, 0.065, col);
      };

      if (waveMode === 0) {
        sampleZ((x) => Math.sin(x) * Math.sin(x), -zSep * 0.5, 0x3b82f6);
        sampleZ((x) => (1 - Math.cos(2 * x)) * 0.5, zSep * 0.5, 0xf59e0b);
        this.makeLabel('sin²(x)', new THREE.Vector3(-2.6, 2.2, -zSep * 0.5), '#1d4ed8');
        this.makeLabel('(1 - cos 2x)/2', new THREE.Vector3(2.2, 2.2, zSep * 0.5), '#b45309');
        return {
          headline: `Chồng khít ${Math.round(merge * 100)}%: sin²(x) ≡ (1 - cos 2x) / 2`,
          detail: `Kéo thanh Chồng sóng lên 100% để thấy 2 dải sóng xanh và vàng nhập làm một trên mọi x!`,
        };
      }
      sampleZ((x) => Math.sin(2 * x), -zSep * 0.5, 0x3b82f6);
      sampleZ((x) => 2 * Math.sin(x) * Math.cos(x), zSep * 0.5, 0xf59e0b);
      this.makeLabel('sin(2x)', new THREE.Vector3(-2.4, 2.1, -zSep * 0.5), '#1d4ed8');
      this.makeLabel('2·sin(x)·cos(x)', new THREE.Vector3(2.2, 2.1, zSep * 0.5), '#b45309');
      return {
        headline: `Chồng khít ${Math.round(merge * 100)}%: sin(2x) ≡ 2·sin(x)·cos(x)`,
        detail: `Tần số tăng gấp đôi so với sin(x); hai sóng trùng khớp hoàn toàn tại 100%.`,
      };
    }

    if (variant === 'taylor_approx_3d') {
      const deg = Math.max(1, Math.min(7, Math.round(p.deg ?? 3)));
      const taylorSin = (x: number) => {
        let sum = x;
        if (deg >= 3) sum -= Math.pow(x, 3) / 6;
        if (deg >= 5) sum += Math.pow(x, 5) / 120;
        if (deg >= 7) sum -= Math.pow(x, 7) / 5040;
        return sum;
      };
      sampleCurve((x) => Math.sin(x) * 1.6, -3.5, 3.5, 0x3b82f6, 0.07);
      sampleCurve((x) => taylorSin(x) * 1.6, -3.5, 3.5, 0xf59e0b, 0.055);
      const errAtPi2 = Math.abs(Math.sin(Math.PI / 2) - taylorSin(Math.PI / 2));
      this.makeLabel('sin(x)', new THREE.Vector3(1.8, 2.0, 0), '#1d4ed8');
      this.makeLabel(`P_${deg}(x)`, new THREE.Vector3(-2.2, 2.0, 0), '#b45309');
      return {
        headline: `Đa thức Maclaurin bậc ${deg} cho sin(x)  |  Sai số tại π/2 ≈ ${fmt(errAtPi2, 5)}`,
        detail: `Tăng bậc đa thức (1 -> 3 -> 5 -> 7) để thấy đường cong vàng ôm khít sóng sin(x) màu xanh!`,
      };
    }

    if (variant === 'ibp_area_proof') {
      const uMax = Math.max(1.2, Math.min(3.5, p.uMax ?? 2.6));
      const pow = Math.max(0.5, Math.min(2.2, p.pow ?? 1.4));
      const vFn = (u: number) => Math.pow(u / uMax, pow) * 2.8;
      const vMax = vFn(uMax);

      // Build blue region under v(u) = integral v du, and amber region left of curve = integral u dv
      const steps = 28;
      const shapeUnder = new THREE.Shape();
      shapeUnder.moveTo(0, 0);
      for (let i = 0; i <= steps; i++) {
        const u = (uMax * i) / steps;
        shapeUnder.lineTo(u, vFn(u));
      }
      shapeUnder.lineTo(uMax, 0);
      shapeUnder.closePath();
      const meshUnder = new THREE.Mesh(
        new THREE.ShapeGeometry(shapeUnder),
        new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      this.contentGroup.add(meshUnder);

      const shapeUpper = new THREE.Shape();
      shapeUpper.moveTo(0, 0);
      shapeUpper.lineTo(0, vMax);
      shapeUpper.lineTo(uMax, vMax);
      for (let i = steps; i >= 0; i--) {
        const u = (uMax * i) / steps;
        shapeUpper.lineTo(u, vFn(u));
      }
      shapeUpper.closePath();
      const meshUpper = new THREE.Mesh(
        new THREE.ShapeGeometry(shapeUpper),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      this.contentGroup.add(meshUpper);

      const rectArea = uMax * vMax;
      const areaVdu = rectArea / (pow + 1);
      const areaUdv = rectArea - areaVdu;
      this.makeLabel(`∫v du ≈ ${fmt(areaVdu)}`, new THREE.Vector3(uMax * 0.65, vMax * 0.25, 0.5), '#1d4ed8');
      this.makeLabel(`∫u dv ≈ ${fmt(areaUdv)}`, new THREE.Vector3(uMax * 0.32, vMax * 0.78, 0.5), '#b45309');

      return {
        headline: `∫u dv (${fmt(areaUdv)}) + ∫v du (${fmt(areaVdu)}) = u·v (${fmt(rectArea)})`,
        detail: `Hai miền xanh và vàng ghép khít thành hình chữ nhật diện tích u·v: chứng minh hình học Tích phân từng phần!`,
      };
    }

    if (variant === 'lagrange_mvt_3d') {
      const a = p.x1 ?? -2;
      const b = Math.max(a + 0.8, p.x2 ?? 2);
      const coef = p.a ?? 0.4;
      const fn = (x: number) => coef * x * x - 1.2;
      const df = (x: number) => 2 * coef * x;
      sampleCurve(fn, -3.5, 3.5, 0x3b82f6, 0.065);

      const A = new THREE.Vector3(a, fn(a), 0);
      const B = new THREE.Vector3(b, fn(b), 0);
      const slope = (B.y - A.y) / (B.x - A.x);
      const c = (a + b) * 0.5;
      const C = new THREE.Vector3(c, fn(c), 0);
      this.pointLabels.add({A,B,C});

      this.addCylinderRod(A, B, 0.055, 0x10b981);
      this.addPointSphere(A, 0.14, 0x10b981);
      this.addPointSphere(B, 0.14, 0x10b981);
      this.addPointSphere(C, 0.16, 0xf59e0b);

      const t1 = new THREE.Vector3(c - 1.8, C.y - 1.8 * slope, 0);
      const t2 = new THREE.Vector3(c + 1.8, C.y + 1.8 * slope, 0);
      this.addCylinderRod(t1, t2, 0.06, 0xf59e0b);
      this.makeLabel(`c = ${fmt(c)}`, C.clone().add(new THREE.Vector3(0, -0.55, 0)), '#b45309');

      return {
        headline: `f'(c) = ${fmt(df(c))} = [f(${fmt(b)}) - f(${fmt(a)})] / (${fmt(b)} - ${fmt(a)}) = ${fmt(slope)}`,
        detail: `Tiếp tuyến vàng tại c = ${fmt(c)} luôn SONG SONG tuyệt đối với dây cung xanh AB (Định lý Lagrange)!`,
      };
    }

    if (variant === 'normal_gauss_3d') {
      const mu = p.mu ?? 0;
      const sigma = Math.max(0.4, Math.min(1.8, p.sigma ?? 1.0));
      const bandK = Math.round(p.bandK ?? 1); // 1, 2, 3 sigma
      const gauss = (x: number) =>
        (1 / (sigma * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * Math.pow((x - mu) / sigma, 2));
      const scaleY = 5.5;
      sampleCurve((x) => gauss(x) * scaleY, -4.0, 4.0, 0x3b82f6, 0.07);

      const xL = Math.max(-4.0, mu - bandK * sigma);
      const xR = Math.min(4.0, mu + bandK * sigma);
      const shape = new THREE.Shape();
      shape.moveTo(xL, 0);
      for (let i = 0; i <= 40; i++) {
        const x = xL + ((xR - xL) * i) / 40;
        shape.lineTo(x, gauss(x) * scaleY);
      }
      shape.lineTo(xR, 0);
      shape.closePath();
      const bandCol = bandK === 1 ? 0x10b981 : bandK === 2 ? 0x3b82f6 : 0x8b5cf6;
      const mesh = new THREE.Mesh(
        new THREE.ShapeGeometry(shape),
        new THREE.MeshBasicMaterial({ color: bandCol, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      );
      mesh.position.z = -0.02;
      this.contentGroup.add(mesh);
      const pctMap: Record<number, string> = { 1: '68.27%', 2: '95.45%', 3: '99.73%' };
      this.makeLabel(`μ±${bandK}σ (${pctMap[bandK] || '68.3%'})`, new THREE.Vector3(mu, gauss(mu) * scaleY + 0.55, 0), '#047857');
      return {
        headline: `N(μ=${fmt(mu, 1)}, σ=${fmt(sigma, 1)})  |  P(|X - μ| ≤ ${bandK}σ) ≈ ${pctMap[bandK] || '68.27%'}`,
        detail: `Quy tắc thực nghiệm 68 – 95 – 99.7%: diện tích dưới đường cong chuông Gauss bằng đúng xác suất!`,
      };
    }

    if (variant === 'cubic_roots') {
      const pCoef = p.pCoef ?? -3;
      const qCoef = p.qCoef ?? 0;
      const fn = (x: number) => x * x * x + pCoef * x + qCoef;
      sampleCurve(fn, -3.5, 3.5, 0x3b82f6, 0.075);

      const roots: number[] = [];
      const xMin = -3.8;
      const xMax = 3.8;
      const step = 0.05;
      let prevX = xMin;
      let prevY = fn(prevX);
      for (let x = xMin + step; x <= xMax; x += step) {
        const y = fn(x);
        if (Math.abs(y) < 0.025 && (roots.length === 0 || Math.abs(x - roots[roots.length - 1]) > 0.22)) {
          roots.push(x);
        } else if (prevY * y < 0) {
          let lo = prevX;
          let hi = x;
          let flo = prevY;
          for (let it = 0; it < 20; it++) {
            const mid = (lo + hi) * 0.5;
            const fm = fn(mid);
            if (flo * fm <= 0) {
              hi = mid;
            } else {
              lo = mid;
              flo = fm;
            }
          }
          const rVal = (lo + hi) * 0.5;
          if (roots.length === 0 || Math.abs(rVal - roots[roots.length - 1]) > 0.15) {
            roots.push(rVal);
          }
        }
        prevX = x;
        prevY = y;
      }

      roots.forEach((rx, idx) => {
        const pt = new THREE.Vector3(rx, 0, 0);
        this.addPointSphere(pt, 0.17, 0xf59e0b);
        this.makeLabel(`x${idx + 1}=${fmt(rx, 2)}`, new THREE.Vector3(rx, 0.55 + (idx % 2) * 0.35, 0), '#b45309');
      });

      const delta3 = -4 * pCoef * pCoef * pCoef - 27 * qCoef * qCoef;
      const pStr = `${pCoef >= 0 ? '+' : '-'} ${fmt(Math.abs(pCoef), 2)}x`;
      const qStr = `${qCoef >= 0 ? '+' : '-'} ${fmt(Math.abs(qCoef), 2)}`;
      const rootSummary =
        delta3 > 0.01 ? '3 nghiệm thực phân biệt' : Math.abs(delta3) <= 0.01 ? 'Nghiệm bội' : '1 nghiệm thực';
      return {
        headline: `x³ ${pStr} ${qStr} = 0  |  Δ₃ = ${fmt(delta3, 1)} (${rootSummary})`,
        detail: `Nghiệm trên trục Ox: ${roots.map((v) => fmt(v, 2)).join(', ') || '1 nghiệm ngoài vùng hiển thị'}. Theo Viète: x₁+x₂+x₃ = 0.`,
      };
    }

    // cubic_integral with nBars Riemann convergence
    const a = p.a ?? 0.25;
    const c = p.c ?? -0.75;
    const d = p.d ?? 1;
    const x1 = Math.min(p.x1 ?? -2, p.x2 ?? 2);
    const x2 = Math.max(p.x1 ?? -2, p.x2 ?? 2);
    const N = Math.max(4, Math.round(p.nBars ?? 24));
    const fn = (x: number) => a * x * x * x + c * x + d;
    sampleCurve(fn, -3.5, 3.5, 0x3b82f6);

    const dx = (x2 - x1) / N;
    let signedInt = 0;
    let absArea = 0;
    for (let i = 0; i < N; i++) {
      const xm = x1 + (i + 0.5) * dx;
      const ym = fn(xm);
      signedInt += ym * dx;
      absArea += Math.abs(ym) * dx;
      const bh = Math.max(0.04, Math.abs(ym));
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(dx * 0.88, bh, 0.28),
        this.mat(ym >= 0 ? 0x10b981 : 0xef4444, 0.58)
      );
      bar.position.set(xm, ym >= 0 ? bh * 0.5 : -bh * 0.5, 0);
      this.contentGroup.add(bar);
    }
    return {
      headline: `Tổng Riemann (${N} lát): ∫f(x)dx ≈ ${fmt(signedInt)}   |   S ≈ ${fmt(absArea)}`,
      detail: `Tăng số lát chia nBars để thấy các thanh chữ nhật ôm khít diện tích chính xác.`,
    };
  }

  // -------------------- 9. INEQUALITY 3D SURFACES --------------------
  private buildInequality3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    if (variant === 'gradient_descent_3d') {
      const lr = Math.max(0.05, Math.min(0.45, p.lr ?? 0.2));
      const nSteps = Math.max(1, Math.min(18, Math.round(p.steps ?? 8)));
      const xStart = p.x0 ?? 2.2;
      const yStart = p.y0 ?? 1.8;
      // Convex elliptic paraboloid f(x, y) = 0.5*x^2 + 1.2*y^2
      const f = (x: number, y: number) => 0.5 * x * x + 1.2 * y * y;
      const gradX = (x: number) => x;
      const gradY = (y: number) => 2.4 * y;

      const segs = 22;
      const rng = 2.6;
      const geo = new THREE.BufferGeometry();
      const pos: number[] = [];
      const indices: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const xv = -rng + (2 * rng * i) / segs;
        for (let j = 0; j <= segs; j++) {
          const yv = -rng + (2 * rng * j) / segs;
          pos.push(xv * 1.1, Math.min(3.9, f(xv, yv) * 0.36), yv * 1.1);
        }
      }
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < segs; j++) {
          const k0 = i * (segs + 1) + j;
          indices.push(k0, k0 + 1, k0 + segs + 1, k0 + 1, k0 + segs + 2, k0 + segs + 1);
        }
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      this.contentGroup.add(new THREE.Mesh(geo, this.mat(0x3b82f6, 0.45)));

      let cx = xStart;
      let cy = yStart;
      const traj: THREE.Vector3[] = [];
      for (let s = 0; s <= nSteps; s++) {
        const pt = new THREE.Vector3(cx * 1.1, Math.min(3.95, f(cx, cy) * 0.36) + 0.08, cy * 1.1);
        traj.push(pt);
        this.addPointSphere(pt, s === nSteps ? 0.14 : 0.08, s === nSteps ? 0xef4444 : 0xf59e0b);
        if (s < nSteps) {
          cx = cx - lr * gradX(cx);
          cy = cy - lr * gradY(cy);
        }
      }
      if (traj.length >= 2) this.addTubeCurve(traj, 0.05, 0xf59e0b);
      this.addPointSphere(new THREE.Vector3(0, 0.08, 0), 0.14, 0x10b981);
      const loss = f(cx, cy);
      const gNorm = Math.hypot(gradX(cx), gradY(cy));
      return {
        headline: `Bước ${nSteps} (η=${fmt(lr, 2)}): (x, y) = (${fmt(cx, 2)}, ${fmt(cy, 2)})   |   f = ${fmt(loss, 3)}, |∇f| = ${fmt(gNorm, 3)}`,
        detail: `Điểm đỏ đi ngược hướng Gradient (-∇f) xuống đáy cực tiểu xanh lá (0, 0); tăng tốc độ học η quá lớn sẽ làm quỹ đạo dao động!`,
        specialState:
          loss < 0.05
            ? { kind: 'optimal', badge: 'HỘI TỤ CỰC TIỂU ∇f ≈ 0', message: `Đã hội tụ sát đáy cực tiểu toàn cục f(0, 0) = 0 sau ${nSteps} bước!` }
            : undefined,
      };
    }

    if (variant === 'engel_titu') {
      const x0 = Math.max(0.5, p.x0 ?? 2.0);
      const y0 = Math.max(0.5, p.y0 ?? 3.0);
      const aFix = 2.0;
      const bFix = 3.0;
      const segs = 20;
      const minV = 0.6;
      const maxV = 4.2;
      const buildSurf = (fn: (x: number, y: number) => number, col: number, op: number) => {
        const geo = new THREE.BufferGeometry();
        const pos: number[] = [];
        const indices: number[] = [];
        for (let i = 0; i <= segs; i++) {
          const xv = minV + ((maxV - minV) * i) / segs;
          for (let j = 0; j <= segs; j++) {
            const yv = minV + ((maxV - minV) * j) / segs;
            pos.push((xv - 2.4) * 1.15, Math.min(3.8, fn(xv, yv) * 0.35), (yv - 2.4) * 1.15);
          }
        }
        for (let i = 0; i < segs; i++) {
          for (let j = 0; j < segs; j++) {
            const k0 = i * (segs + 1) + j;
            indices.push(k0, k0 + 1, k0 + segs + 1, k0 + 1, k0 + segs + 2, k0 + segs + 1);
          }
        }
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        this.contentGroup.add(new THREE.Mesh(geo, this.mat(col, op)));
      };
      const lhsFn = (xv: number, yv: number) => (aFix * aFix) / xv + (bFix * bFix) / yv;
      const rhsFn = (xv: number, yv: number) => ((aFix + bFix) * (aFix + bFix)) / (xv + yv);
      buildSurf(lhsFn, 0x3b82f6, 0.52);
      buildSurf(rhsFn, 0xf59e0b, 0.82);

      const vL = lhsFn(x0, y0);
      const vR = rhsFn(x0, y0);
      const px = (x0 - 2.4) * 1.15;
      const pz = (y0 - 2.4) * 1.15;
      const pTop = new THREE.Vector3(px, Math.min(3.8, vL * 0.35), pz);
      const pBot = new THREE.Vector3(px, Math.min(3.8, vR * 0.35), pz);
      this.addCylinderRod(pBot, pTop, 0.06, 0xef4444);
      this.addPointSphere(pTop, 0.14, 0x1d4ed8);
      this.addPointSphere(pBot, 0.14, 0xd97706);
      return {
        headline: `Engel/Titu (a=2, b=3): 4/${fmt(x0)} + 9/${fmt(y0)} = ${fmt(vL, 3)} ≥ 25/(${fmt(x0 + y0)}) = ${fmt(vR, 3)}`,
        detail: `Mặt xanh dương (a²/x + b²/y) luôn nằm trên mặt vàng ((a+b)²/(x+y)); tiếp xúc đúng khi a/x = b/y (x/y = 2/3)!`,
      };
    }

    if (variant === 'schur_3d') {
      const a0 = Math.max(0.2, p.x ?? p.a ?? 1.8);
      const b0 = Math.max(0.2, p.y ?? p.b ?? 1.2);
      const c0 = 1.0;
      const segs = 20;
      const minV = 0.2;
      const maxV = 2.4;
      const buildSurf = (fn: (a: number, b: number) => number, col: number, op: number) => {
        const geo = new THREE.BufferGeometry();
        const pos: number[] = [];
        const indices: number[] = [];
        for (let i = 0; i <= segs; i++) {
          const av = minV + ((maxV - minV) * i) / segs;
          for (let j = 0; j <= segs; j++) {
            const bv = minV + ((maxV - minV) * j) / segs;
            pos.push((av - 1.3) * 2.0, Math.min(3.8, fn(av, bv) * 0.11), (bv - 1.3) * 2.0);
          }
        }
        for (let i = 0; i < segs; i++) {
          for (let j = 0; j < segs; j++) {
            const k0 = i * (segs + 1) + j;
            indices.push(k0, k0 + 1, k0 + segs + 1, k0 + 1, k0 + segs + 2, k0 + segs + 1);
          }
        }
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        this.contentGroup.add(new THREE.Mesh(geo, this.mat(col, op)));
      };
      const lhsFn = (a: number, b: number) => a ** 3 + b ** 3 + c0 ** 3 + 3 * a * b * c0;
      const rhsFn = (a: number, b: number) => a * b * (a + b) + b * c0 * (b + c0) + c0 * a * (c0 + a);
      buildSurf(lhsFn, 0x3b82f6, 0.56);
      buildSurf(rhsFn, 0x10b981, 0.84);
      const vL = lhsFn(a0, b0);
      const vR = rhsFn(a0, b0);
      const px = (a0 - 1.3) * 2.0;
      const pz = (b0 - 1.3) * 2.0;
      const pTop = new THREE.Vector3(px, Math.min(3.8, vL * 0.11), pz);
      const pBot = new THREE.Vector3(px, Math.min(3.8, vR * 0.11), pz);
      this.addCylinderRod(pBot, pTop, 0.06, 0xf59e0b);
      this.addPointSphere(pTop, 0.14, 0x1d4ed8);
      this.addPointSphere(pBot, 0.14, 0x059669);
      return {
        headline: `Schur bậc 3 (c=1): VT = ${fmt(vL, 2)} ≥ VP = ${fmt(vR, 2)}   |   Hiệu = ${fmt(vL - vR, 3)} ≥ 0`,
        detail: `Mặt xanh dương (a³+b³+c³+3abc) luôn nằm trên mặt xanh lá (∑ab(a+b)); chạm nhau khi a = b = c = 1!`,
      };
    }

    if (variant === 'holder_muirhead_3d') {
      const a0 = p.a ?? 2.0;
      const b0 = p.b ?? 1.2;
      const c0 = 1.0;
      const segs = 20;
      const minV = 0.3;
      const maxV = 2.6;

      const buildSurf = (fn: (a: number, b: number) => number, col: number, op: number) => {
        const geo = new THREE.BufferGeometry();
        const pos: number[] = [];
        const indices: number[] = [];
        for (let i = 0; i <= segs; i++) {
          const a = minV + ((maxV - minV) * i) / segs;
          for (let j = 0; j <= segs; j++) {
            const b = minV + ((maxV - minV) * j) / segs;
            pos.push((a - 1.45) * 1.9, Math.min(3.8, fn(a, b) * 0.14), (b - 1.45) * 1.9);
          }
        }
        for (let i = 0; i < segs; i++) {
          for (let j = 0; j < segs; j++) {
            const k0 = i * (segs + 1) + j;
            indices.push(k0, k0 + 1, k0 + segs + 1, k0 + 1, k0 + segs + 2, k0 + segs + 1);
          }
        }
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        this.contentGroup.add(new THREE.Mesh(geo, this.mat(col, op)));
      };

      // Muirhead [3,0,0] >= [2,1,0] >= [1,1,1] with c = 1
      const lhsFn = (a: number, b: number) => a * a * a + b * b * b + 1;
      const rhsFn = (a: number, b: number) => a * a * b + b * b * 1 + 1 * a;
      buildSurf(lhsFn, 0x3b82f6, 0.72);
      buildSurf(rhsFn, 0x10b981, 0.85);

      const vL = lhsFn(a0, b0);
      const vR = rhsFn(a0, b0);
      const px = (a0 - 1.45) * 1.9;
      const pz = (b0 - 1.45) * 1.9;
      const pTop = new THREE.Vector3(px, Math.min(3.8, vL * 0.14), pz);
      const pBot = new THREE.Vector3(px, Math.min(3.8, vR * 0.14), pz);
      this.addCylinderRod(pBot, pTop, 0.06, 0xf59e0b);
      this.addPointSphere(pTop, 0.14, 0x2563eb);
      this.addPointSphere(pBot, 0.14, 0x059669);

      return {
        headline: `Muirhead [3,0,0] ≻ [2,1,0]:  VT = ${fmt(vL, 2)} ≥ VP = ${fmt(vR, 2)}  (c = ${c0})`,
        detail: `Mặt xanh dương (a³+b³+1) luôn nằm phía trên mặt xanh lá (a²b+b²+a); tiếp xúc duy nhất tại a = b = c = 1!`,
      };
    }

    if (variant === 'am_gm') {
      const x0 = p.x0 ?? 1;
      const y0 = p.y0 ?? 4;
      const segs = 24;
      const minV = 0.2;
      const maxV = 4.4;

      const buildSurface = (fn: (x: number, y: number) => number, color: number, opacity: number) => {
        const geo = new THREE.BufferGeometry();
        const pos: number[] = [];
        const indices: number[] = [];
        for (let i = 0; i <= segs; i++) {
          const x = minV + ((maxV - minV) * i) / segs;
          for (let j = 0; j <= segs; j++) {
            const y = minV + ((maxV - minV) * j) / segs;
            pos.push(x - 2.3, fn(x, y), y - 2.3);
          }
        }
        for (let i = 0; i < segs; i++) {
          for (let j = 0; j < segs; j++) {
            const a = i * (segs + 1) + j;
            const b = a + 1;
            const c = (i + 1) * (segs + 1) + j;
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
          }
        }
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        this.contentGroup.add(new THREE.Mesh(geo, this.mat(color, opacity)));
      };

      buildSurface((x, y) => (x + y) * 0.5, 0x3b82f6, 0.42);
      buildSurface((x, y) => Math.sqrt(x * y), 0xf59e0b, 0.72);

      const am = (x0 + y0) * 0.5;
      const gm = Math.sqrt(x0 * y0);
      const pAm = new THREE.Vector3(x0 - 2.3, am, y0 - 2.3);
      const pGm = new THREE.Vector3(x0 - 2.3, gm, y0 - 2.3);
      this.addPointSphere(pAm, 0.14, 0x1d4ed8);
      this.addPointSphere(pGm, 0.14, 0xd97706);
      this.addCylinderRod(pGm, pAm, 0.06, 0xef4444);
      this.makeLabel(`AM=${fmt(am)} >= GM=${fmt(gm)}`, pAm.clone().add(new THREE.Vector3(0, 0.55, 0)), '#dc2626');
      return {
        headline: `AM = (${fmt(x0)}+${fmt(y0)})/2 = ${fmt(am)}  >=  GM = √(${fmt(x0 * y0)}) = ${fmt(gm)}`,
        detail: `Mặt phẳng xanh luôn nằm trên mặt cong vàng và tiếp xúc tại đường x = y.`,
      };
    }

    if (variant === 'am_gm_3var') {
      const x = p.x ?? 4;
      const y = p.y ?? 2;
      const V = 8;
      const z = V / (x * y);
      const box = new THREE.Mesh(new THREE.BoxGeometry(x, z, y), this.mat(0x3b82f6, 0.55));
      box.position.set(-2.4, z * 0.5, 0);
      this.contentGroup.add(box);
      const cube = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), this.mat(0xf59e0b, 0.72));
      cube.position.set(2.4, 1.0, 0);
      this.contentGroup.add(cube);

      const sum1 = x + y + z;
      const stp1 = 2 * (x * y + y * z + z * x);
      this.makeLabel(`Tổng=${fmt(sum1)} | Stp=${fmt(stp1)}`, new THREE.Vector3(-2.4, z + 0.55, 0), '#1d4ed8');
      this.makeLabel(`Lập phương min: Tổng=6 | Stp=24`, new THREE.Vector3(2.4, 2.55, 0), '#b45309');
      return {
        headline: `(x+y+z)/3 = ${fmt(sum1 / 3)} >= ∛8 = 2   |   Tổng = ${fmt(sum1)} >= 6`,
        detail: `Cùng thể tích V = 8, hình lập phương (2×2×2) có tổng cạnh và diện tích vỏ nhỏ nhất!`,
      };
    }

    if (variant === 'cauchy_schwarz') {
      this.addAxes3D(4.0, true);
      const a = new THREE.Vector3(p.a1 ?? 2, p.a3 ?? 2, p.a2 ?? 1);
      const b = new THREE.Vector3(p.b1 ?? 1, p.b3 ?? 0, p.b2 ?? 3);
      this.addArrow3D(new THREE.Vector3(0, 0, 0), a, 0x3b82f6, 0.08);
      this.addArrow3D(new THREE.Vector3(0, 0, 0), b, 0xf59e0b, 0.08);
      const dot = a.dot(b);
      const la2 = a.lengthSq();
      const lb2 = b.lengthSq();
      const projLen = lb2 > 1e-5 ? dot / lb2 : 0;
      const proj = b.clone().multiplyScalar(projLen);
      this.addCylinderRod(a, proj, 0.035, 0xef4444, 0.8);
      this.addPointSphere(proj, 0.11, 0xef4444);
      return {
        headline: `(a·b)² = ${fmt(dot * dot)} <= |a|²·|b|² = ${fmt(la2 * lb2)}`,
        detail: `Độ dài hình chiếu vuông góc luôn nhỏ hơn hoặc bằng độ dài vectơ gốc.`,
      };
    }

    // jensen
    this.addAxes3D(4.2, false);
    const x1 = p.x1 ?? -2;
    const x2 = p.x2 ?? 4;
    const t = p.t ?? 0.5;
    const fn = (x: number) => 0.25 * x * x;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 50; i++) {
      const x = -4 + (8 * i) / 50;
      pts.push(new THREE.Vector3(x, fn(x), 0));
    }
    this.addTubeCurve(pts, 0.06, 0x3b82f6);
    const P1 = new THREE.Vector3(x1, fn(x1), 0);
    const P2 = new THREE.Vector3(x2, fn(x2), 0);
    this.addCylinderRod(P1, P2, 0.055, 0xf59e0b);
    const xm = (1 - t) * x1 + t * x2;
    const chordY = (1 - t) * fn(x1) + t * fn(x2);
    const curveY = fn(xm);
    const Pchord = new THREE.Vector3(xm, chordY, 0);
    const Pcurve = new THREE.Vector3(xm, curveY, 0);
    this.pointLabels.add({P1,P2,U:Pchord,V:Pcurve});
    this.addCylinderRod(Pcurve, Pchord, 0.065, 0xef4444);
    this.addPointSphere(Pchord, 0.14, 0xf59e0b);
    this.addPointSphere(Pcurve, 0.14, 0x10b981);
    return {
      headline: `f(${fmt(xm)}) = ${fmt(curveY)}  <=  (1-t)f(x₁)+tf(x₂) = ${fmt(chordY)}`,
      detail: `Dây cung vàng luôn nằm phía trên lòng chảo hàm lồi 0.25x².`,
    };
  }

  // -------------------- 10. NUMBER THEORY 3D --------------------
  private buildNumberTheory3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    if (variant === 'crt_qr_3d') {
      const m = Math.max(3, Math.min(7, Math.round(p.m ?? 5)));
      const n = Math.max(3, Math.min(7, Math.round(p.n ?? 4)));
      const xVal = Math.round(p.x ?? 11);
      const r1 = ((xVal % m) + m) % m;
      const r2 = ((xVal % n) + n) % n;
      const sp = 0.82;

      for (let i = 0; i < m; i++) {
        for (let j = 0; j < n; j++) {
          const isMatch = i === r1 && j === r2;
          const h = isMatch ? 1.55 : 0.35 + ((i * 3 + j * 5) % 4) * 0.12;
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(0.62, h, 0.62),
            this.mat(isMatch ? 0xf59e0b : 0x3b82f6, isMatch ? 0.96 : 0.55)
          );
          box.position.set((i - (m - 1) * 0.5) * sp, h * 0.5, (j - (n - 1) * 0.5) * sp);
          this.contentGroup.add(box);
          if (isMatch) {
            this.makeLabel(`x≡(${r1},${r2})`, box.position.clone().add(new THREE.Vector3(0, 1.15, 0)), '#b45309');
          }
        }
      }

      return {
        headline: `Định lý Trung Hoa (CRT): x = ${xVal} ↔ (${r1} mod ${m}, ${r2} mod ${n}) trong Z_${m} × Z_${n}`,
        detail: `Khi gcd(${m}, ${n}) = 1, mỗi cặp số dư (r₁, r₂) xác định duy nhất một ô trên lưới 3D theo modulo ${m * n}.`,
      };
    }

    if (variant === 'ramsey_turan_3d') {
      const pattern = Math.round(p.pattern ?? 0);
      const R = 2.4;
      const verts: THREE.Vector3[] = [];
      for (let i = 0; i < 6; i++) {
        const th = (Math.PI / 2) + (2 * Math.PI * i) / 6;
        const v = new THREE.Vector3(R * Math.cos(th), R * Math.sin(th), 0);
        verts.push(v);
        this.addPointSphere(v, 0.16, 0x0f172a);
        this.makeLabel(`V${i + 1}`, v.clone().multiplyScalar(1.2), '#1e293b');
      }

      // Deterministic 2-coloring of K6 edges, highlighting a guaranteed monochromatic triangle
      const isRed = (i: number, j: number) => ((i * 7 + j * 13 + pattern * 3) % 2) === 0;
      let tri: [number, number, number] | null = null;
      let triCol = 0xef4444;
      for (let a = 0; a < 6 && !tri; a++) {
        for (let b = a + 1; b < 6 && !tri; b++) {
          for (let c = b + 1; c < 6 && !tri; c++) {
            const c1 = isRed(a, b);
            const c2 = isRed(b, c);
            const c3 = isRed(a, c);
            if (c1 === c2 && c2 === c3) {
              tri = [a, b, c];
              triCol = c1 ? 0xef4444 : 0x2563eb;
            }
          }
        }
      }

      for (let i = 0; i < 6; i++) {
        for (let j = i + 1; j < 6; j++) {
          const inTri = tri !== null && tri.includes(i) && tri.includes(j);
          const col = isRed(i, j) ? 0xef4444 : 0x3b82f6;
          this.addCylinderRod(verts[i], verts[j], inTri ? 0.075 : 0.025, col);
        }
      }

      return {
        headline: `Định lý Ramsey R(3, 3) = 6  |  Tam giác đơn sắc tìm thấy: ΔV${(tri?.[0] ?? 0) + 1}V${(tri?.[1] ?? 1) + 1}V${(tri?.[2] ?? 2) + 1}`,
        detail: `Với mọi cách tô 2 màu Đỏ/Xanh cho 15 cạnh của K₆, luôn tồn tại ít nhất 1 tam giác đơn sắc (in đậm ${triCol === 0xef4444 ? 'Đỏ' : 'Xanh'})!`,
      };
    }

    if (variant === 'catalan_dyck_3d') {
      const n = Math.max(2, Math.min(5, Math.round(p.n ?? 4)));
      const sc = 0.85;
      // Draw grid & diagonal y = x
      for (let i = 0; i <= n; i++) {
        this.addCylinderRod(
          new THREE.Vector3((i - n * 0.5) * sc, -n * 0.5 * sc, 0),
          new THREE.Vector3((i - n * 0.5) * sc, n * 0.5 * sc, 0),
          0.018,
          0x94a3b8
        );
        this.addCylinderRod(
          new THREE.Vector3(-n * 0.5 * sc, (i - n * 0.5) * sc, 0),
          new THREE.Vector3(n * 0.5 * sc, (i - n * 0.5) * sc, 0),
          0.018,
          0x94a3b8
        );
      }
      // Forbidden barrier diagonal y = x
      this.addCylinderRod(
        new THREE.Vector3(-n * 0.5 * sc, -n * 0.5 * sc, 0.02),
        new THREE.Vector3(n * 0.5 * sc, n * 0.5 * sc, 0.02),
        0.045,
        0xef4444
      );
      // Sample valid Dyck path staying on/above y = x (U, R, U, U, R, R...)
      const pathPts: THREE.Vector3[] = [];
      let cx = 0;
      let cy = 0;
      const pushPt = () => pathPts.push(new THREE.Vector3((cx - n * 0.5) * sc, (cy - n * 0.5) * sc, 0.08));
      pushPt();
      for (let k = 0; k < n; k++) {
        cy += 1;
        pushPt();
        cx += 1;
        pushPt();
      }
      this.addTubeCurve(pathPts, 0.06, 0x10b981);
      const catalan = [1, 1, 2, 5, 14, 42][n] ?? 14;

      return {
        headline: `Số Catalan C_${n} = (1/(${n}+1))·C(${2 * n}, ${n}) = ${catalan} đường đi Dyck`,
        detail: `Nguyên lý phản xạ André: C_n = C(2n,n) - C(2n,n-1) đếm mọi đường đi không cắt qua đường chéo đỏ y = x.`,
      };
    }

    if (variant === 'pigeonhole') {
      const n = Math.round(p.n ?? 10);
      const k = Math.max(2, Math.round(p.k ?? 3));
      const minMax = Math.ceil(n / k);
      const counts = Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0));
      const step = 2.0;
      const ox = -((k - 1) * step) * 0.5;
      counts.forEach((cnt, idx) => {
        const x = ox + idx * step;
        const isMax = cnt === minMax;
        const tray = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 0.24, 1.5),
          this.mat(isMax ? 0xf59e0b : 0x3b82f6, 0.72)
        );
        tray.position.set(x, 0.12, 0);
        this.contentGroup.add(tray);
        for (let b = 0; b < cnt; b++) {
          const row = Math.floor(b / 2);
          const col = b % 2;
          this.addPointSphere(
            new THREE.Vector3(x + (col - 0.5) * 0.45, 0.5 + row * 0.44, 0),
            0.2,
            isMax ? 0xef4444 : 0x10b981
          );
        }
        this.makeLabel(`${cnt} bóng`, new THREE.Vector3(x, 2.2, 0), isMax ? '#dc2626' : '#1d4ed8');
      });
      return {
        headline: `⌈${n} / ${k}⌉ = ${minMax}   =>   Ít nhất 1 khay có >= ${minMax} quả bóng`,
        detail: `Phân bố đều nhất là (${counts.join(', ')}), khay đầy nhất vẫn có ${minMax} quả.`,
      };
    }

    if (variant === 'euclid_gcd') {
      let a = Math.max(2, Math.round(p.a ?? 18));
      let b = Math.max(2, Math.round(p.b ?? 12));
      const origA = a;
      const origB = b;
      const g = gcd(a, b);
      const sc = 7.5 / Math.max(a, b);
      const ox = -(a * sc) * 0.5;
      const oz = -(b * sc) * 0.5;
      let curX = ox;
      let curZ = oz;
      const palette = [0x3b82f6, 0x10b981, 0x8b5cf6, 0xf59e0b, 0xec4899];
      let stepIdx = 0;
      while (a > 0 && b > 0 && stepIdx < 24) {
        if (a >= b) {
          const sq = new THREE.Mesh(
            new THREE.BoxGeometry(b * sc - 0.05, 0.34, b * sc - 0.05),
            this.mat(a === b ? 0xf59e0b : palette[stepIdx % palette.length], 0.9)
          );
          sq.position.set(curX + b * sc * 0.5, 0.18, curZ + b * sc * 0.5);
          this.contentGroup.add(sq);
          this.makeLabel(`${b}×${b}`, sq.position.clone().add(new THREE.Vector3(0, 0.45, 0)));
          curX += b * sc;
          a -= b;
        } else {
          const sq = new THREE.Mesh(
            new THREE.BoxGeometry(a * sc - 0.05, 0.34, a * sc - 0.05),
            this.mat(a === b ? 0xf59e0b : palette[stepIdx % palette.length], 0.9)
          );
          sq.position.set(curX + a * sc * 0.5, 0.18, curZ + a * sc * 0.5);
          this.contentGroup.add(sq);
          this.makeLabel(`${a}×${a}`, sq.position.clone().add(new THREE.Vector3(0, 0.45, 0)));
          curZ += a * sc;
          b -= a;
        }
        stepIdx++;
      }
      return {
        headline: `gcd(${origA}, ${origB}) = ${g}   |   lcm(${origA}, ${origB}) = ${(origA * origB) / g}`,
        detail: `Viên gạch vuông cuối cùng vừa khít có kích thước đúng ${g} × ${g}!`,
      };
    }

    if (variant === 'modular_clock') {
      const a = Math.round(p.a ?? 2);
      const modN = Math.max(5, Math.round(p.p ?? 7));
      const kMax = Math.round(p.kMax ?? 6);
      const R = 3.2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.04, 10, 64), this.mat(0xcbd5e1));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.2;
      this.contentGroup.add(ring);

      const nodePos = (v: number) => {
        const ang = -Math.PI * 0.5 + (v / modN) * Math.PI * 2;
        return new THREE.Vector3(R * Math.cos(ang), 0.25, R * Math.sin(ang));
      };
      for (let i = 0; i < modN; i++) {
        const pt = nodePos(i);
        this.addPointSphere(pt, i === 1 ? 0.18 : 0.12, i === 1 ? 0xf59e0b : 0x64748b);
        this.makeLabel(
          String(i),
          pt.clone().multiplyScalar(1.18).setY(0.45),
          i === 1 ? '#b45309' : '#334155',
          'rgba(255,255,255,0.88)',
          0.78
        );
      }
      let cur = 1;
      for (let k = 1; k <= kMax; k++) {
        const next = (cur * a) % modN;
        this.addArrow3D(nodePos(cur), nodePos(next), k === kMax ? 0xf59e0b : 0x3b82f6, 0.045);
        cur = next;
      }
      return {
        headline: `${a}^${kMax} ≡ ${cur} (mod ${modN})`,
        detail: cur === 1 ? `Đã khép vòng về điểm vàng 1 đúng theo định lý đồng dư!` : `Đang dừng tại vị trí dư ${cur}.`,
      };
    }

    // pascal_newton
    const n = Math.min(6, Math.max(1, Math.round(p.n ?? 4)));
    const kPick = Math.min(n, Math.max(0, Math.round(p.kPick ?? 2)));
    const rowVals: number[][] = [];
    for (let r = 0; r <= n; r++) {
      const row: number[] = [];
      for (let k = 0; k <= r; k++) {
        if (k === 0 || k === r) row.push(1);
        else row.push(rowVals[r - 1][k - 1] + rowVals[r - 1][k]);
      }
      rowVals.push(row);
    }
    const maxC = Math.max(...rowVals[n]);
    rowVals.forEach((row, r) => {
      const z = (r - n * 0.5) * 0.95;
      row.forEach((val, k) => {
        const x = (k - r * 0.5) * 0.95;
        const h = 0.3 + (val / maxC) * 2.8;
        const isActiveRow = r === n;
        const isPicked = isActiveRow && k === kPick;
        const colHex = isPicked ? 0xef4444 : isActiveRow ? 0xf59e0b : 0x3b82f6;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.68, h, 0.68), this.mat(colHex, isActiveRow ? 0.95 : 0.65));
        bar.position.set(x, h * 0.5, z);
        this.contentGroup.add(bar);
        if (isActiveRow) {
          this.makeLabel(String(val), new THREE.Vector3(x, h + 0.42, z), isPicked ? '#dc2626' : '#b45309');
        }
      });
    });

    const chosen = rowVals[n][kPick];
    return {
      headline: `Hàng n=${n}: [${rowVals[n].join(', ')}]   |   C(${n}, ${kPick}) = ${chosen}`,
      detail: `Tổng hệ số hàng ${n} là 2^${n} = ${Math.pow(2, n)}.`,
    };
  }

  // -------------------- 11. VECTOR 3D --------------------
  private buildVector3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    this.addAxes3D(4.4, variant !== 'dot_2d' && variant !== 'matrix_det_3d' && variant !== 'eigenvector_2d');

    if (variant === 'eigenvector_2d') {
      // Symmetric 2x2 matrix A = [[2.2, 0.8], [0.8, 1.4]] -> real orthogonal eigenvectors!
      const a11 = p.a ?? 2.2;
      const a12 = p.b ?? 0.8;
      const a22 = p.d ?? 1.4;
      const deg = p.deg ?? 32;
      const rad = (deg * Math.PI) / 180;
      const vx = Math.cos(rad);
      const vy = Math.sin(rad);
      const avx = a11 * vx + a12 * vy;
      const avy = a12 * vx + a22 * vy;

      // Unit circle + Image ellipse A(S^1)
      const circPts: THREE.Vector3[] = [];
      const ellPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 72; i++) {
        const th = (i / 72) * Math.PI * 2;
        const ux = Math.cos(th);
        const uy = Math.sin(th);
        circPts.push(new THREE.Vector3(ux * 1.4, uy * 1.4, 0));
        ellPts.push(new THREE.Vector3((a11 * ux + a12 * uy) * 1.4, (a12 * ux + a22 * uy) * 1.4, 0));
      }
      this.addTubeCurve(circPts, 0.03, 0x94a3b8);
      this.addTubeCurve(ellPts, 0.04, 0x8b5cf6);

      const cross2 = vx * avy - vy * avx;
      const dot2 = vx * avx + vy * avy;
      const avLen = Math.hypot(avx, avy);
      const sinAng = Math.abs(cross2) / Math.max(1e-5, avLen);
      const isEigen = sinAng < 0.08;

      const O = new THREE.Vector3(0, 0, 0);
      const V = new THREE.Vector3(vx * 1.4, vy * 1.4, 0.04);
      const AV = new THREE.Vector3(avx * 1.4, avy * 1.4, 0.08);
      this.pointLabels.add({O,V,AV});
      this.addArrow3D(O, V, 0x2563eb, 0.075);
      this.addArrow3D(O, AV, isEigen ? 0x10b981 : 0xf59e0b, 0.085);
      this.makeLabel('v', V.clone().multiplyScalar(1.16), '#1d4ed8');
      this.makeLabel(isEigen ? `Av = ${fmt(dot2, 2)}v` : 'Av', AV.clone().multiplyScalar(1.1), isEigen ? '#047857' : '#b45309');

      // Exact eigenvalues of symmetric 2x2
      const tr = a11 + a22;
      const det = a11 * a22 - a12 * a12;
      const disc = Math.sqrt(Math.max(0, tr * tr - 4 * det));
      const lam1 = (tr + disc) * 0.5;
      const lam2 = (tr - disc) * 0.5;

      return {
        headline: isEigen
          ? `VECTƠ RIÊNG!  Av = ${fmt(dot2, 2)}·v   |   λ₁ = ${fmt(lam1, 2)}, λ₂ = ${fmt(lam2, 2)}`
          : `Góc v = ${deg}°  |  |Av| = ${fmt(avLen, 2)}, lệch phương ${fmt((Math.asin(Math.min(1, sinAng)) * 180) / Math.PI, 1)}°`,
        detail: `Quay vectơ v (xanh dương) quanh vòng tròn đơn vị: khi v trùng phương Av (phát sáng xanh lá), ta tìm được Vectơ riêng & Trị riêng λ!`,
        specialState: isEigen
          ? { kind: 'eigen', badge: `KHỚP VECTƠ RIÊNG (λ ≈ ${fmt(dot2, 2)})`, message: `Av cùng phương với v: ma trận A chỉ co giãn v đúng hệ số λ = ${fmt(dot2, 2)}!` }
          : undefined,
      };
    }

    if (variant === 'matrix_det_3d') {
      const a = p.a ?? 2;
      const b = p.b ?? 1;
      const c = p.c ?? 0.5;
      const d = p.d ?? 1.5;
      const t = Math.max(0, Math.min(100, p.morphPct ?? 100)) / 100;

      const lerp = (x0: number, x1: number) => x0 + (x1 - x0) * t;
      const col1 = new THREE.Vector3(lerp(1, a), lerp(0, c), 0);
      const col2 = new THREE.Vector3(lerp(0, b), lerp(1, d), 0);
      const sum = col1.clone().add(col2);

      // Reference unit square wireframe
      const uShape = new THREE.Shape();
      uShape.moveTo(0, 0);
      uShape.lineTo(1, 0);
      uShape.lineTo(1, 1);
      uShape.lineTo(0, 1);
      uShape.closePath();
      const uMesh = new THREE.Mesh(new THREE.ShapeGeometry(uShape), this.mat(0x94a3b8, 0.25));
      uMesh.position.z = -0.05;
      this.contentGroup.add(uMesh);

      const det = a * d - b * c;
      const curDet = col1.x * col2.y - col1.y * col2.x;
      const pShape = new THREE.Shape();
      pShape.moveTo(0, 0);
      pShape.lineTo(col1.x, col1.y);
      pShape.lineTo(sum.x, sum.y);
      pShape.lineTo(col2.x, col2.y);
      pShape.closePath();
      const pMesh = new THREE.Mesh(
        new THREE.ShapeGeometry(pShape),
        new THREE.MeshBasicMaterial({ color: curDet >= 0 ? 0x10b981 : 0xef4444, transparent: true, opacity: 0.52, side: THREE.DoubleSide })
      );
      this.contentGroup.add(pMesh);

      this.addArrow3D(new THREE.Vector3(0, 0, 0.1), col1.clone().setZ(0.1), 0x3b82f6, 0.07);
      this.addArrow3D(new THREE.Vector3(0, 0, 0.1), col2.clone().setZ(0.1), 0xf59e0b, 0.07);
      this.makeLabel(`Ae₁=(${fmt(col1.x, 1)};${fmt(col1.y, 1)})`, col1.clone().add(new THREE.Vector3(0.25, -0.35, 0.2)), '#1d4ed8');
      this.makeLabel(`Ae₂=(${fmt(col2.x, 1)};${fmt(col2.y, 1)})`, col2.clone().add(new THREE.Vector3(-0.2, 0.38, 0.2)), '#b45309');

      return {
        headline: `det(A) = (${fmt(a)})(${fmt(d)}) - (${fmt(b)})(${fmt(c)}) = ${fmt(det)}   |   Diện tích = ${fmt(Math.abs(det))}`,
        detail: `Hình vuông đơn vị (S=1) biến dạng ${Math.round(t * 100)}% thành hình bình hành diện tích |det(A)| = ${fmt(Math.abs(curDet))}!`,
      };
    }

    if (variant === 'dot_2d') {
      const u = new THREE.Vector3(p.ux ?? 4, p.uy ?? 0, 0);
      const v = new THREE.Vector3(p.vx ?? 2, p.vy ?? 3, 0);
      this.addArrow3D(new THREE.Vector3(0, 0, 0), u, 0x3b82f6, 0.075);
      this.addArrow3D(new THREE.Vector3(0, 0, 0), v, 0xf59e0b, 0.075);
      this.addArrow3D(new THREE.Vector3(0, 0, 0), u.clone().add(v), 0x8b5cf6, 0.05);
      const dot = u.dot(v);
      const lu = u.length();
      const lv = v.length();
      const deg =
        lu > 1e-4 && lv > 1e-4
          ? (Math.acos(Math.max(-1, Math.min(1, dot / (lu * lv)))) * 180) / Math.PI
          : 0;
      return {
        headline: `u · v = ${fmt(dot)}   |   Góc (u, v) ≈ ${fmt(deg, 1)}°`,
        detail: `|u| = ${fmt(lu)}, |v| = ${fmt(lv)}.`,
      };
    }

    if (variant === 'skew_lines') {
      const gapZ = p.gapZ ?? 2.5;
      const skewRad = ((p.skewDeg ?? 90) * Math.PI) / 180;
      const shiftX = p.shiftX ?? 0;

      const p1A = new THREE.Vector3(-4.2, 0, 0);
      const p1B = new THREE.Vector3(4.2, 0, 0);
      const dir2 = new THREE.Vector3(Math.cos(skewRad), 0, Math.sin(skewRad));
      const c2 = new THREE.Vector3(shiftX, gapZ, 0);
      const p2A = c2.clone().addScaledVector(dir2, -4.2);
      const p2B = c2.clone().addScaledVector(dir2, 4.2);

      this.addCylinderRod(p1A, p1B, 0.07, 0x3b82f6);
      this.addCylinderRod(p2A, p2B, 0.07, 0x10b981);

      const H = new THREE.Vector3(shiftX, 0, 0);
      const K = new THREE.Vector3(shiftX, gapZ, 0);
      this.pointLabels.add({H,K});
      this.addCylinderRod(H, K, 0.085, 0xef4444);
      this.addPointSphere(H, 0.14, 0xf59e0b);
      this.addPointSphere(K, 0.14, 0xf59e0b);
      this.makeLabel(`d = ${fmt(gapZ)}`, H.clone().add(K).multiplyScalar(0.5).add(new THREE.Vector3(0.6, 0, 0)), '#dc2626');
      return {
        headline: `Đoạn vuông góc chung HK: d(d₁, d₂) = ${fmt(gapZ)}`,
        detail: `Dù trượt tâm hay đổi góc chéo ${p.skewDeg ?? 90}°, đoạn đỏ HK luôn vuông góc cả d₁ lẫn d₂.`,
      };
    }

    const u = new THREE.Vector3(p.ux ?? 3, 0, p.uy ?? 0);
    const v = new THREE.Vector3(p.vx ?? 1, p.vz ?? 1, p.vy ?? 2);
    const w = new THREE.Vector3().crossVectors(u, v);
    this.addArrow3D(new THREE.Vector3(0, 0, 0), u, 0x3b82f6, 0.075);
    this.addArrow3D(new THREE.Vector3(0, 0, 0), v, 0x10b981, 0.075);
    this.addArrow3D(new THREE.Vector3(0, 0, 0), w.clone().multiplyScalar(0.55), 0xf59e0b, 0.085);

    const geo = new THREE.BufferGeometry();
    const sum = u.clone().add(v);
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, 0, u.x, u.y, u.z, sum.x, sum.y, sum.z, v.x, v.y, v.z], 3)
    );
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.computeVertexNormals();
    this.contentGroup.add(new THREE.Mesh(geo, this.mat(0x38bdf8, 0.45)));

    const area = w.length();
    this.makeLabel(`[u, v] (S=${fmt(area)})`, w.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, 0.45, 0)), '#b45309');
    return {
      headline: `S_hình bình hành = |[u, v]| = ${fmt(area)}`,
      detail: `Vectơ tích có hướng màu vàng luôn vuông góc với cả mặt phẳng chứa u và v.`,
    };
  }

  // -------------------- 12. SOLID 3D --------------------
  private buildSolid3D(variant: string, p: Record<string, number>): SandboxRenderResult {
    if (variant === 'cavalieri_sphere') {
      const R = Math.max(1.2, Math.min(2.6, p.r ?? 2.0));
      const sliceFrac = Math.max(0.05, Math.min(0.95, (p.slicePct ?? 50) / 100));
      const y = sliceFrac * R;
      const rSlice = Math.sqrt(Math.max(0, R * R - y * y));

      // Left: Hemisphere of radius R at x = -2.4
      const lx = -2.4;
      const hemi = new THREE.Mesh(
        new THREE.SphereGeometry(R, 36, 20, 0, Math.PI * 2, 0, Math.PI / 2),
        this.mat(0x3b82f6, 0.28)
      );
      hemi.position.set(lx, 0, 0);
      this.contentGroup.add(hemi);

      // Horizontal disk slice at height y inside hemisphere (area = pi*(R^2 - y^2))
      const disk = new THREE.Mesh(
        new THREE.CylinderGeometry(rSlice, rSlice, 0.08, 40),
        this.mat(0x10b981, 0.88)
      );
      disk.position.set(lx, y, 0);
      this.contentGroup.add(disk);

      // Right: Cylinder (R, R) minus inverted Cone (R, R) at x = +2.4
      const rx = 2.4;
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(R, R, R, 36, 1, true),
        this.mat(0x6366f1, 0.2)
      );
      cyl.position.set(rx, R * 0.5, 0);
      this.contentGroup.add(cyl);

      const invCone = new THREE.Mesh(
        new THREE.ConeGeometry(R, R, 36),
        this.mat(0xef4444, 0.25)
      );
      invCone.rotation.x = Math.PI;
      invCone.position.set(rx, R * 0.5, 0);
      this.contentGroup.add(invCone);

      // Annulus slice at height y between cylinder (R) and inverted cone (radius = y)
      const annShape = new THREE.Shape();
      annShape.absarc(0, 0, R, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, Math.max(0.05, y), 0, Math.PI * 2, true);
      annShape.holes.push(hole);
      const annMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(annShape, { depth: 0.08, bevelEnabled: false }),
        this.mat(0xf59e0b, 0.88)
      );
      annMesh.rotation.x = Math.PI / 2;
      annMesh.position.set(rx, y + 0.04, 0);
      this.contentGroup.add(annMesh);

      const sliceArea = Math.PI * (R * R - y * y);
      const vSphere = (4 / 3) * Math.PI * R ** 3;
      this.makeLabel(`Nửa cầu: S(y) = π(R²-y²) = ${fmt(sliceArea, 2)}`, new THREE.Vector3(lx, R + 0.65, 0), '#047857');
      this.makeLabel(`Trụ − Nón: S(y) = πR²-πy² = ${fmt(sliceArea, 2)}`, new THREE.Vector3(rx, R + 0.65, 0), '#b45309');

      return {
        headline: `Cavalieri (y=${fmt(y, 2)}): S_tròn = S_vành khăn = ${fmt(sliceArea, 2)}  ⇒  V_cầu = (4/3)πR³ = ${fmt(vSphere, 2)}`,
        detail: `Mọi lát cắt ở cùng độ cao y đều có diện tích bằng nhau tuyệt đối ⇒ V_nửa cầu = V_trụ - V_nón = πR³ - ⅓πR³ = ⅔πR³!`,
        specialState: { kind: 'equality', badge: 'ĐẲNG TÍCH CAVALIERI', message: `S_cắt(nửa cầu) = S_cắt(trụ - nón) = ${fmt(sliceArea, 2)} tại mọi cao độ y!` },
      };
    }

    if (variant === 'conic_sections_3d') {
      const tiltDeg = Math.max(0, Math.min(82, p.tiltDeg ?? p.cutAngle ?? 22));
      const planeY = p.planeY ?? 1.2;
      const coneH = 3.2;
      const coneR = 3.2; // half-angle = 45 deg
      const tiltRad = (tiltDeg * Math.PI) / 180;

      // Upper and lower cones meeting at origin
      const upCone = new THREE.Mesh(
        new THREE.ConeGeometry(coneR, coneH, 40, 1, true),
        this.mat(0x3b82f6, 0.22)
      );
      upCone.position.y = coneH * 0.5;
      upCone.rotation.x = Math.PI;
      this.contentGroup.add(upCone);

      const loCone = new THREE.Mesh(
        new THREE.ConeGeometry(coneR, coneH, 40, 1, true),
        this.mat(0x3b82f6, 0.22)
      );
      loCone.position.y = -coneH * 0.5;
      this.contentGroup.add(loCone);

      // Cutting plane y = planeY + x * tan(tiltRad)
      const planeMesh = new THREE.Mesh(
        new THREE.BoxGeometry(6.6, 0.06, 6.6),
        this.mat(0x10b981, 0.34)
      );
      planeMesh.position.y = planeY;
      planeMesh.rotation.z = tiltRad;
      this.contentGroup.add(planeMesh);

      // Trace intersection points x^2 + z^2 = y^2 with y = planeY + x*tan(tilt)
      const tanT = Math.tan(tiltRad);
      const upperBranch: THREE.Vector3[] = [];
      const lowerBranch: THREE.Vector3[] = [];
      for (let i = 0; i <= 120; i++) {
        const phi = (i / 120) * Math.PI * 2;
        const denomUp = 1 - Math.cos(phi) * tanT;
        if (denomUp > 0.08) {
          const yVal = planeY / denomUp;
          if (yVal >= 0 && yVal <= coneH) {
            upperBranch.push(new THREE.Vector3(yVal * Math.cos(phi), yVal, yVal * Math.sin(phi)));
          }
        }
        const denomLo = 1 + Math.cos(phi) * tanT;
        if (denomLo < -0.08) {
          const yVal = planeY / denomLo; // negative on lower cone
          if (yVal < 0 && Math.abs(yVal) <= coneH) {
            const rLo = -yVal;
            lowerBranch.push(new THREE.Vector3(rLo * Math.cos(phi), yVal, rLo * Math.sin(phi)));
          }
        }
      }
      if (upperBranch.length >= 3) this.addTubeCurve(upperBranch, 0.075, 0xf59e0b);
      if (lowerBranch.length >= 3) this.addTubeCurve(lowerBranch, 0.075, 0xf59e0b);

      const conicName =
        tiltDeg < 2
          ? 'Đường tròn (e = 0)'
          : tiltDeg < 44
            ? 'Đường Elip (0 < e < 1)'
            : tiltDeg <= 46
              ? 'Đường Parabol (e = 1)'
              : 'Đường Hypebol (e > 1)';
      this.makeLabel(conicName, new THREE.Vector3(0, 3.6, 0), '#b45309');

      return {
        headline: `Góc nghiêng mặt cắt ${tiltDeg}° (góc sinh nón 45°)  =>  ${conicName}`,
        detail: `Nghiêng mặt phẳng xanh từ 0° -> 25° -> 45° -> 70° để thấy giao tuyến vàng biến hình: Tròn -> Elip -> Parabol -> Hypebol!`,
      };
    }

    if (variant === 'frustum_proof') {
      const R = p.R ?? p.r1 ?? 2.8;
      const r = Math.min(R - 0.3, p.r ?? p.r2 ?? 1.4);
      const h = p.h ?? 3.0;
      const lift = (Math.max(0, Math.min(100, p.cutPct ?? 55)) / 100) * 1.9;
      const hSmall = (h * r) / Math.max(0.15, R - r);
      const hTotal = h + hSmall;

      const frustum = new THREE.Mesh(
        new THREE.CylinderGeometry(r, R, h, 36),
        this.mat(0x3b82f6, 0.78)
      );
      frustum.position.y = h * 0.5;
      this.contentGroup.add(frustum);

      const topCap = new THREE.Mesh(
        new THREE.ConeGeometry(r, Math.min(4.0, hSmall), 36),
        this.mat(0xf59e0b, 0.72)
      );
      topCap.position.y = h + Math.min(4.0, hSmall) * 0.5 + lift;
      this.contentGroup.add(topCap);

      const vBig = (Math.PI * R * R * hTotal) / 3;
      const vSmall = (Math.PI * r * r * hSmall) / 3;
      const vFrustum = (Math.PI * h * (R * R + r * r + R * r)) / 3;
      this.makeLabel(`V_cụt = ${fmt(vFrustum)}`, new THREE.Vector3(R + 0.7, h * 0.5, 0), '#1d4ed8');
      this.makeLabel(`Chóp cắt bỏ = ${fmt(vSmall)}`, new THREE.Vector3(0, h + Math.min(4.0, hSmall) + lift + 0.4, 0), '#b45309');

      return {
        headline: `V_nón cụt = V_lớn (${fmt(vBig)}) - V_nhỏ (${fmt(vSmall)}) = (πh/3)(R²+r²+Rr) = ${fmt(vFrustum)}`,
        detail: `Kéo thanh Tách chóp trên để thấy khối cụt chính là hiệu hai hình nón đồng dạng!`,
      };
    }

    if (variant === 'space_dist_3strokes_3d') {
      // Right-corner pyramid S.ABC with SA ⊥ (ABC) and AB ⊥ AC
      const sa = Math.max(1.2, Math.min(5.0, p.sa ?? 3.0));
      const ab = Math.max(1.2, Math.min(5.0, p.ab ?? 3.0));
      const ac = Math.max(1.2, Math.min(5.0, p.ac ?? 3.0));
      const sc = 0.82;

      const A = new THREE.Vector3(-1.4, 0, -1.2);
      const B = new THREE.Vector3(A.x + ab * sc, 0, A.z);
      const C = new THREE.Vector3(A.x, 0, A.z + ac * sc);
      const S = new THREE.Vector3(A.x, sa * sc, A.z);
      this.pointLabels.add({S,A,B,C});

      // Stroke 1: E = foot of A on BC
      const BC = C.clone().sub(B);
      const tE = A.clone().sub(B).dot(BC) / Math.max(1e-6, BC.lengthSq());
      const E = B.clone().add(BC.clone().multiplyScalar(tE));

      // Stroke 2: segment SE, Stroke 3: H = foot of A on SE
      const SE = E.clone().sub(S);
      const tH = A.clone().sub(S).dot(SE) / Math.max(1e-6, SE.lengthSq());
      const H = S.clone().add(SE.clone().multiplyScalar(tH));

      // Translucent base (ABC) and side face (SBC)
      const addTriFace = (p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, col: number, op: number) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z], 3));
        g.computeVertexNormals();
        this.contentGroup.add(new THREE.Mesh(g, this.mat(col, op)));
      };
      addTriFace(A, B, C, 0x94a3b8, 0.28);
      addTriFace(S, B, C, 0x3b82f6, 0.24);
      addTriFace(S, A, E, 0xf59e0b, 0.22);

      // Pyramid wireframe edges
      [[A, B], [B, C], [C, A], [S, A], [S, B], [S, C]].forEach(([u, v]) =>
        this.addCylinderRod(u, v, 0.036, 0x475569)
      );
      // 3-stroke highlight rods: Stroke 1 (AE green), Stroke 2 (SE amber), Stroke 3 (AH rose)
      this.addCylinderRod(A, E, 0.055, 0x10b981);
      this.addCylinderRod(S, E, 0.055, 0xf59e0b);
      this.addCylinderRod(A, H, 0.068, 0xe11d48);

      [
        { pt: A, lbl: 'A', col: 0x0f172a, tc: '#0f172a', off: new THREE.Vector3(-0.32, 0.18, -0.25) },
        { pt: B, lbl: 'B', col: 0x3b82f6, tc: '#1d4ed8', off: new THREE.Vector3(0.28, 0.18, -0.2) },
        { pt: C, lbl: 'C', col: 0x3b82f6, tc: '#1d4ed8', off: new THREE.Vector3(-0.25, 0.18, 0.3) },
        { pt: S, lbl: 'S', col: 0x6366f1, tc: '#4338ca', off: new THREE.Vector3(-0.3, 0.3, 0) },
        { pt: E, lbl: 'E (Nét 1)', col: 0x10b981, tc: '#047857', off: new THREE.Vector3(0.35, 0.16, 0.28) },
        { pt: H, lbl: 'H (Nét 3: d)', col: 0xe11d48, tc: '#be123c', off: new THREE.Vector3(0.45, 0.25, 0.15) },
      ].forEach((n) => {
        this.addPointSphere(n.pt, 0.11, n.col);
        this.makeLabel(n.lbl, n.pt.clone().add(n.off), n.tc);
      });

      const aeLen = (ab * ac) / Math.sqrt(ab * ab + ac * ac);
      const ahLen = 1 / Math.sqrt(1 / (sa * sa) + 1 / (ab * ab) + 1 / (ac * ac));
      const phiDeg = (Math.atan(sa / aeLen) * 180) / Math.PI;
      const isSym = Math.abs(sa - ab) < 0.05 && Math.abs(ab - ac) < 0.05;

      return {
        headline: `3 nét kẻ: AE = ${fmt(aeLen)}, d(A,(SBC)) = AH = ${fmt(ahLen)}  |  Góc nhị diện φ = ∠SEA = ${fmt(phiDeg, 1)}°`,
        detail: `Kiểm chứng: 1/AH² = 1/SA² + 1/AB² + 1/AC² = ${fmt(1 / (ahLen * ahLen), 3)}  |  Nét 1: AE⊥BC (xanh), Nét 2: SE (cam), Nét 3: AH⊥SE (đỏ).`,
        specialState: isSym
          ? { kind: 'equality', badge: 'TAM DIỆN VUÔNG CÂN', message: `SA = AB = AC = ${fmt(sa)} ⇒ d(A,(SBC)) = a/√3 = ${fmt(ahLen)} và tan φ = √2 (φ ≈ 54.7°)!` }
          : undefined,
      };
    }

    if (variant === 'cube_three_pyramids') {
      const a = p.a ?? 3.5;
      const t = (p.explode ?? 65) / 100;
      const sc = 0.85;
      const S = a * sc;
      const h = S * 0.5;
      // Cube vertices in [-h, h]^3, apex at (h, h, h)
      const apex = new THREE.Vector3(h, h, h);

      const addPyr = (
        basePts: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3],
        offset: THREE.Vector3,
        color: number
      ) => {
        const [p0, p1, p2, p3] = basePts.map((pt) => pt.clone().add(offset));
        const ap = apex.clone().add(offset);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            [
              p0.x, p0.y, p0.z,
              p1.x, p1.y, p1.z,
              p2.x, p2.y, p2.z,
              p3.x, p3.y, p3.z,
              ap.x, ap.y, ap.z,
            ],
            3
          )
        );
        geo.setIndex([0, 1, 2, 0, 2, 3, 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
        geo.computeVertexNormals();
        this.contentGroup.add(new THREE.Mesh(geo, this.mat(color, 0.65)));
        [
          [p0, p1], [p1, p2], [p2, p3], [p3, p0],
          [p0, ap], [p1, ap], [p2, ap], [p3, ap],
        ].forEach(([u, v]) => this.addCylinderRod(u, v, 0.032, color));
      };

      const shiftY = h + 0.15;
      // Pyramid 1: Bottom face y = -h
      addPyr(
        [
          new THREE.Vector3(-h, -h + shiftY, -h),
          new THREE.Vector3(h, -h + shiftY, -h),
          new THREE.Vector3(h, -h + shiftY, h),
          new THREE.Vector3(-h, -h + shiftY, h),
        ].map((v) => v.setY(-h)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3],
        new THREE.Vector3(0, shiftY - t * 0.9, 0),
        0x3b82f6
      );
      // Pyramid 2: Left face x = -h
      addPyr(
        [
          new THREE.Vector3(-h, -h, -h),
          new THREE.Vector3(-h, h, -h),
          new THREE.Vector3(-h, h, h),
          new THREE.Vector3(-h, -h, h),
        ],
        new THREE.Vector3(-t * 1.15, shiftY + t * 0.25, 0),
        0x10b981
      );
      // Pyramid 3: Back face z = -h
      addPyr(
        [
          new THREE.Vector3(-h, -h, -h),
          new THREE.Vector3(h, -h, -h),
          new THREE.Vector3(h, h, -h),
          new THREE.Vector3(-h, h, -h),
        ],
        new THREE.Vector3(0, shiftY + t * 0.25, -t * 1.15),
        0xf59e0b
      );

      const vCube = a ** 3;
      return {
        headline: `V_lập phương = ${fmt(vCube)} = 3 × V_chóp  =>  V_chóp = ${fmt(vCube / 3)}`,
        detail: `1 hình lập phương tách khít thành đúng 3 hình chóp bằng nhau (xanh dương, lá, vàng)!`,
      };
    }

    if (variant === 'oxyz_point_plane') {
      this.addAxes3D(4.2, true);
      const x0 = p.x0 ?? 2;
      const y0 = p.y0 ?? 1.5;
      const z0 = p.z0 ?? 3.2;
      const dPlane = p.planeD ?? 1;

      const plane = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.08, 6.0), this.mat(0x10b981, 0.36));
      plane.position.y = dPlane;
      this.contentGroup.add(plane);

      const M = new THREE.Vector3(x0, z0, y0);
      const H = new THREE.Vector3(x0, dPlane, y0);
      this.pointLabels.add({M,H});
      this.addPointSphere(M, 0.16, 0x3b82f6);
      this.addPointSphere(H, 0.14, 0xf59e0b);
      this.addCylinderRod(M, H, 0.065, 0xef4444);
      this.makeLabel(`M(${fmt(x0)}; ${fmt(y0)}; ${fmt(z0)})`, M.clone().add(new THREE.Vector3(0.4, 0.4, 0)), '#1d4ed8');
      this.makeLabel(`H`, H.clone().add(new THREE.Vector3(0.3, -0.35, 0)), '#b45309');
      return {
        headline: `d(M, (P)) = MH = |${fmt(z0)} - ${fmt(dPlane)}| = ${fmt(Math.abs(z0 - dPlane))}`,
        detail: `Đoạn đỏ MH vuông góc với mặt phẳng (P) tại hình chiếu H.`,
      };
    }

    if (variant === 'box' || variant === 'box_3d') {
      const a = p.a ?? 4;
      const b = p.b ?? 3;
      const c = p.c ?? 2;
      const sc = 0.72;
      const aw = a * sc;
      const bw = b * sc;
      const ch = c * sc;
      const box = new THREE.Mesh(new THREE.BoxGeometry(aw, ch, bw), this.mat(0x3b82f6, 0.25));
      box.position.y = ch * 0.5;
      this.contentGroup.add(box);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(aw, ch, bw)),
        new THREE.LineBasicMaterial({ color: 0x1d4ed8 })
      );
      edges.position.y = ch * 0.5;
      this.contentGroup.add(edges);
      this.pointLabels.add({'A':new THREE.Vector3(-aw/2,0,bw/2), 'B':new THREE.Vector3(aw/2,0,bw/2), 'C':new THREE.Vector3(aw/2,0,-bw/2), 'D':new THREE.Vector3(-aw/2,0,-bw/2), 'A′':new THREE.Vector3(-aw/2,ch,bw/2), 'B′':new THREE.Vector3(aw/2,ch,bw/2), 'C′':new THREE.Vector3(aw/2,ch,-bw/2), 'D′':new THREE.Vector3(-aw/2,ch,-bw/2)});

      for (let i = 0; i < Math.round(a); i++) {
        for (let j = 0; j < Math.round(b); j++) {
          for (let k = 0; k < Math.round(c); k++) {
            const unit = new THREE.Mesh(
              new THREE.BoxGeometry(sc * 0.86, sc * 0.86, sc * 0.86),
              this.mat((i + j + k) % 2 === 0 ? 0x38bdf8 : 0x10b981, 0.65)
            );
            unit.position.set((i + 0.5) * sc - aw * 0.5, (k + 0.5) * sc, (j + 0.5) * sc - bw * 0.5);
            this.contentGroup.add(unit);
          }
        }
      }
      const V = a * b * c;
      const Stp = 2 * (a * b + b * c + c * a);
      return {
        headline: `V = ${a} × ${b} × ${c} = ${fmt(V)}   |   S_tp = ${fmt(Stp)}`,
        detail: `Bên trong chứa đúng ${V} khối lập phương đơn vị 1×1×1.`,
      };
    }

    if (variant === 'cone_cylinder') {
      const r = p.r ?? 3;
      const h = p.h ?? 4;
      const sc = 0.72;
      const R = r * sc;
      const H = h * sc;
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 36, 1, false), this.mat(0x38bdf8, 0.26));
      cyl.position.y = H * 0.5;
      this.contentGroup.add(cyl);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(R * 0.97, H, 36), this.mat(0xf59e0b, 0.78));
      cone.position.y = H * 0.5;
      this.contentGroup.add(cone);

      const vCyl = Math.PI * r * r * h;
      const vCone = vCyl / 3;
      return {
        headline: `V_trụ = ${fmt(vCyl)}   |   V_nón = 1/3 · V_trụ = ${fmt(vCone)}`,
        detail: `Khối nón vàng nằm gọn trong khối trụ xanh chung bán kính R = ${r}, chiều cao h = ${h}.`,
      };
    }

    if (variant === 'simson_ratio') {
      const pp = p.p ?? 0.5;
      const qq = p.q ?? 0.8;
      const rr = p.r ?? 0.5;
      const S = new THREE.Vector3(0, 4.4, 0);
      const A = new THREE.Vector3(-2.8, 0.15, 2.0);
      const B = new THREE.Vector3(2.8, 0.15, 2.0);
      const C = new THREE.Vector3(0, 0.15, -2.8);
      const Ap = S.clone().lerp(A, pp);
      const Bp = S.clone().lerp(B, qq);
      const Cp = S.clone().lerp(C, rr);
      this.pointLabels.add({S,A,B,C,"A′":Ap,"B′":Bp,"C′":Cp});

      [
        [S, A], [S, B], [S, C], [A, B], [B, C], [C, A],
      ].forEach(([u, v]) => this.addCylinderRod(u, v, 0.055, 0x3b82f6));

      const cutGeo = new THREE.BufferGeometry();
      cutGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([Ap.x, Ap.y, Ap.z, Bp.x, Bp.y, Bp.z, Cp.x, Cp.y, Cp.z], 3)
      );
      cutGeo.setIndex([0, 1, 2]);
      cutGeo.computeVertexNormals();
      this.contentGroup.add(new THREE.Mesh(cutGeo, this.mat(0xf59e0b, 0.72)));

      this.addPointSphere(Ap, 0.12, 0xf59e0b);
      this.addPointSphere(Bp, 0.12, 0xf59e0b);
      this.addPointSphere(Cp, 0.12, 0xf59e0b);
      this.makeLabel('S', S.clone().add(new THREE.Vector3(0, 0.4, 0)));

      const ratio = pp * qq * rr;
      return {
        headline: `V_S.A'B'C' / V_S.ABC = ${fmt(pp)} × ${fmt(qq)} × ${fmt(rr)} = ${fmt(ratio, 3)} (${fmt(ratio * 100, 1)}%)`,
        detail: `Mặt phẳng cắt màu vàng tách chóp đỉnh S.A'B'C'.`,
      };
    }

    if (variant === 'euler_polyhedron') {
      const t = Math.round(p.polyType ?? 2);
      let geo: THREE.BufferGeometry;
      let stats = { name: 'Hình lập phương', V: 8, E: 12, F: 6 };
      if (t === 1) {
        geo = new THREE.TetrahedronGeometry(2.6);
        stats = { name: 'Tứ diện đều', V: 4, E: 6, F: 4 };
      } else if (t === 3) {
        geo = new THREE.OctahedronGeometry(2.5);
        stats = { name: 'Bát diện đều', V: 6, E: 12, F: 8 };
      } else if (t === 4) {
        geo = new THREE.IcosahedronGeometry(2.5);
        stats = { name: 'Nhị thập diện đều', V: 12, E: 30, F: 20 };
      } else {
        geo = new THREE.BoxGeometry(3.2, 3.2, 3.2);
      }

      const solid = new THREE.Mesh(geo, this.mat(0x38bdf8, 0.55));
      solid.position.y = 2.4;
      this.contentGroup.add(solid);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x1d4ed8 }));
      edges.position.y = 2.4;
      this.contentGroup.add(edges);

      const posAttr = geo.getAttribute('position');
      const uniq = new Map<string, THREE.Vector3>();
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const key = `${vx.toFixed(2)},${vy.toFixed(2)},${vz.toFixed(2)}`;
        if (!uniq.has(key)) uniq.set(key, new THREE.Vector3(vx, vy + 2.4, vz));
      }
      uniq.forEach((pt) => this.addPointSphere(pt, 0.13, 0xf59e0b));

      return {
        headline: `${stats.name}: V=${stats.V}, E=${stats.E}, F=${stats.F}  =>  V - E + F = ${stats.V - stats.E + stats.F}`,
        detail: `Đếm các chấm vàng (V đỉnh), cạnh xanh (E cạnh) và mặt kính (F mặt).`,
      };
    }

    if (variant === 'oxyz_sphere_plane') {
      this.addAxes3D(4.2, true);
      const r = p.r ?? 3;
      const d = p.planeH ?? 1.8;
      const sc = 0.78;
      const R = r * sc;
      const D = d * sc;

      const sphere = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 24), this.mat(0x38bdf8, 0.34));
      this.contentGroup.add(sphere);

      const plane = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.08, 5.6), this.mat(0x10b981, 0.38));
      plane.position.y = D;
      this.contentGroup.add(plane);

      this.addCylinderRod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, D, 0), 0.06, 0xef4444);
      if (d < r) {
        const rInter = Math.sqrt(r * r - d * d);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rInter * sc, 0.065, 12, 64), this.mat(0xf59e0b));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = D + 0.04;
        this.contentGroup.add(ring);
        return {
          headline: `r_giao tuyến = √(${r}² - ${fmt(d)}²) = ${fmt(rInter)}`,
          detail: `Khoảng cách tâm I tới mặt phẳng d = ${fmt(d)} < R = ${r}.`,
        };
      }
      return {
        headline: d === r ? `Tiếp xúc (d = R = ${r}, r = 0)` : `Không cắt nhau (d = ${fmt(d)} > R = ${r})`,
        detail: `Thể tích khối cầu V = (4/3)πR³ ≈ ${fmt((4 / 3) * Math.PI * r ** 3)}.`,
      };
    }

    // pyramid
    const a = p.a ?? 4;
    const h = p.h ?? 4.5;
    const sc = 0.72;
    const half = a * sc * 0.5;
    const H = h * sc;
    const A = new THREE.Vector3(-half, 0.15, half);
    const B = new THREE.Vector3(half, 0.15, half);
    const C = new THREE.Vector3(half, 0.15, -half);
    const D = new THREE.Vector3(-half, 0.15, -half);
    const O = new THREE.Vector3(0, 0.15, 0);
    const S = new THREE.Vector3(0, 0.15 + H, 0);
    const M = B.clone().add(C).multiplyScalar(0.5);
    this.pointLabels.add({A,B,C,D,S,M,O});

    [
      [A, B], [B, C], [C, D], [D, A], [S, A], [S, B], [S, C], [S, D],
    ].forEach(([u, v]) => this.addCylinderRod(u, v, 0.06, 0x3b82f6));

    this.addCylinderRod(S, O, 0.065, 0xf59e0b);
    this.addCylinderRod(O, M, 0.055, 0x10b981);
    this.addCylinderRod(S, M, 0.045, 0xef4444);

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z, D.x, D.y, D.z, S.x, S.y, S.z], 3)
    );
    pGeo.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4, 0, 2, 1, 0, 3, 2]);
    pGeo.computeVertexNormals();
    this.contentGroup.add(new THREE.Mesh(pGeo, this.mat(0x38bdf8, 0.25)));

    this.makeLabel('S', S.clone().add(new THREE.Vector3(0, 0.4, 0)), '#b45309');
    this.makeLabel('O', O.clone().add(new THREE.Vector3(-0.3, 0.3, 0)), '#b45309');
    const vol = (a * a * h) / 3;
    const phiDeg = (Math.atan2(h, a * 0.5) * 180) / Math.PI;
    return {
      headline: `V = (1/3)·${a}²·${h} = ${fmt(vol)}   |   Góc mặt bên φ ≈ ${fmt(phiDeg, 1)}°`,
      detail: `Tam giác vuông SOM (vàng - xanh - đỏ) xác định góc giữa mặt bên và đáy.`,
    };
  }
}
