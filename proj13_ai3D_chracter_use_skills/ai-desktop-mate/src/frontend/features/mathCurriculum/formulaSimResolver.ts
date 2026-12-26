import './angleAndCalculusScenes';
import './matrixScenes';
import './statisticScenes';
import './theoremScenes';
import './advancedScenes';
import './solidScenes';
import './combinatorialScenes';
import './waveScenes';
import './functionScenes';
import './coordinateScenes';
import './projectiveScenes';
import './numberScenes';
import './quantityScenes';
import './elementaryScenes';
import './appliedScenes';
import './triangleScenes';
import './circleScenes';
import './algebraScenes';
import { focusSpec } from './sceneKit';
import { discreteSpec } from './discreteModels';
import { foundationModel } from './foundationSurfaces';
import { formulaPlot } from './formulaAlgebra';
import type {
  MathCameraPreset,
  MathFormulaEntry,
  MathLessonItem,
  MathParamDef,
  MathSandboxKind,
} from './types';

export interface ResolvedFormulaSim {
  shared?: boolean;
  sandboxKind: MathSandboxKind;
  sandboxVariant: string;
  defaultCamera: MathCameraPreset;
  params: MathParamDef[];
  preset: Record<string, number>;
  sandboxHint: string;
}

function makeIdentityLabSim(
  exprId: number,
  defaultX0: number,
  hint: string,
  xMin = -2.4,
  xMax = 2.4
): ResolvedFormulaSim {
  return {
    sandboxKind: 'function_3d',
    sandboxVariant: 'formula_lab_3d',
    defaultCamera: '3d',
    params: [
      { key: 'mergePct', label: 'Chồng khít VT ≡ VP', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
      { key: 'x0', label: 'Điểm kiểm chứng x₀', min: xMin, max: xMax, step: 0.1, defaultValue: defaultX0 },
      { key: 'exprId', label: 'Mã công thức', min: exprId, max: exprId, step: 1, defaultValue: exprId },
    ],
    preset: { exprId, mergePct: 65, x0: defaultX0 },
    sandboxHint: hint,
  };
}

function makeDerivLabSim(
  exprId: number,
  defaultX0: number,
  xMin: number,
  xMax: number,
  hint: string
): ResolvedFormulaSim {
  return {
    sandboxKind: 'function_3d',
    sandboxVariant: 'formula_lab_3d',
    defaultCamera: 'front',
    params: [
      { key: 'x0', label: 'Tiếp điểm x₀', min: xMin, max: xMax, step: 0.1, defaultValue: defaultX0 },
      { key: 'exprId', label: 'Mã đạo hàm', min: exprId, max: exprId, step: 1, defaultValue: exprId },
    ],
    preset: { exprId, x0: defaultX0 },
    sandboxHint: hint,
  };
}

function makeIntegralLabSim(
  exprId: number,
  defaultB: number,
  bMin: number,
  bMax: number,
  hint: string
): ResolvedFormulaSim {
  return {
    sandboxKind: 'function_3d',
    sandboxVariant: 'formula_lab_3d',
    defaultCamera: 'front',
    params: [
      { key: 'x0', label: 'Cận trên b', min: bMin, max: bMax, step: 0.1, defaultValue: defaultB },
      { key: 'exprId', label: 'Mã nguyên hàm', min: exprId, max: exprId, step: 1, defaultValue: exprId },
    ],
    preset: { exprId, x0: defaultB },
    sandboxHint: hint,
  };
}

function buildLessonFallbackSim(
  lesson: MathLessonItem,
  entry: MathFormulaEntry,
  _entryIndex: number
): ResolvedFormulaSim {
  const preset: Record<string, number> = {};
  for (const p of lesson.params) {
    preset[p.key] = p.defaultValue;
  }
  const plot = (lesson.grade<=5 ? foundationModel(entry.name) : discreteSpec(lesson.grade,entry.name,lesson.id,entry.tex)) ?? formulaPlot(entry);
  if (plot) return plot;
  return {
    shared:true,
    sandboxKind: lesson.sandboxKind,
    sandboxVariant: lesson.sandboxVariant,
    defaultCamera: lesson.defaultCamera || '3d',
    params: lesson.params,
    preset,
    sandboxHint: `Mô hình chung của bài ${lesson.title}. Mở Gia sư để dựng mô hình riêng cho ${entry.name}.`,
  };
}

/**
 * Resolves ANY sub-formula entry into an exact, live-wired Three.js 2D/3D simulation.
 */
export function resolveSubFormulaSim(
  lesson: MathLessonItem,
  entry: MathFormulaEntry,
  entryIndex: number
): ResolvedFormulaSim {
  const focus=focusSpec(lesson.id+'|'+entry.name);
  if(focus)return focus;
  return calculationSpec(lesson,entry,entryIndex);
}

// Các bài tính nhẩm vẫn dùng biểu thức số và miền giá trị gốc.
export function calculationSpec(lesson:MathLessonItem,entry:MathFormulaEntry,entryIndex:number):ResolvedFormulaSim{
  lesson=lesson.exampleModel??lesson;
  if(lesson.id==='g9-alg-cramer'&&['Định thức hệ 2 ẩn','Công thức nghiệm Cramer'].includes(entry.name)){
    return {sandboxKind:'function_3d',sandboxVariant:entry.name.startsWith('Định thức')?'system:det':'system:cramer',
      params:lesson.params,defaultCamera:'front',preset:{},sandboxHint:entry.name};
  }
  if(lesson.id==='imo-nt-lte-orders'&&entry.name.startsWith('Định lý Zsigmondy')||
     lesson.id==='imo-comb-graph-ramsey-turan'&&entry.name==='Các số Ramsey kinh điển'){
    const spec=discreteSpec(lesson.grade,entry.name,lesson.id,entry.tex);
    if(spec){spec.params[1].defaultValue=entry.name.startsWith('Định lý Zsigmondy')?6:0;return spec;}
  }
  // 1. Always respect explicit hand-crafted sandbox presets on the formula entry first.
  if (entry.sandboxPreset && Object.keys(entry.sandboxPreset).length > 0) {
    const preset: Record<string, number> = {};
    for (const p of lesson.params) {
      preset[p.key] =
        entry.sandboxPreset[p.key] !== undefined ? entry.sandboxPreset[p.key] : p.defaultValue;
    }
    return {
      sandboxKind: lesson.sandboxKind,
      sandboxVariant: lesson.sandboxVariant,
      defaultCamera: lesson.defaultCamera || '3d',
      params: lesson.params,
      preset,
      sandboxHint: `Mô phỏng trực tiếp: ${entry.name}. Kéo thanh trượt để quan sát sự biến thiên.`,
    };
  }

  const nameLow = entry.name.toLowerCase();
  const texLow = entry.tex.toLowerCase();
  const texCompact = texLow.replace(/\s+/g, '');
  const hay = `${nameLow} ${texLow}`;
  const isCalcLesson =
    lesson.id.includes('calc') ||
    lesson.id.includes('deriv') ||
    lesson.id.includes('integral') ||
    lesson.id.includes('antideriv') ||
    lesson.id.includes('revolution') ||
    lesson.id.includes('diff-eq');

  // =========================================================================
  // SECTION 0: BESPOKE 2D/3D VISUAL PROOF SIMULATIONS (HIGHEST PRIORITY)
  // =========================================================================
  if (
    nameLow.includes('tổng lập phương') ||
    nameLow.includes('nicomachus') ||
    texLow.includes('\\sum_{k=1}^{n} k^3') ||
    texLow.includes('1^3 + 2^3')
  ) {
    return {
      sandboxKind: 'blocks_3d',
      sandboxVariant: 'sum_cubes_squares',
      defaultCamera: 'front',
      params: [
        { key: 'n', label: 'Số tầng n (1³ + ... + n³)', min: 2, max: 6, step: 1, defaultValue: 4 },
      ],
      preset: { n: 4 },
      sandboxHint: 'Lát vuông Nicomachus 2D: k hình vuông cạnh k ghép khít thành hình vuông lớn cạnh T_n = 1 + 2 + ... + n!',
    };
  }
  if (
    texLow.includes('\\sum_{k=1}^{n} k^2') ||
    texLow.includes('1^2 + 2^2') ||
    (nameLow.includes('tổng bình phương') &&
      (nameLow.includes('liên tiếp') ||
        nameLow.includes('tự nhiên') ||
        nameLow.includes('tháp') ||
        texLow.includes('n(n+1)(2n+1)') ||
        texLow.includes('\\sum')))
  ) {
    return {
      sandboxKind: 'blocks_3d',
      sandboxVariant: 'sum_squares_pyramids',
      defaultCamera: '3d',
      params: [
        { key: 'n', label: 'Số tầng tháp n', min: 2, max: 7, step: 1, defaultValue: 4 },
        { key: 'assemble', label: 'Ghép 3 tháp (%)', min: 0, max: 100, step: 5, defaultValue: 75, unit: '%' },
      ],
      preset: { n: 4, assemble: 75 },
      sandboxHint: 'Ghép 3 tháp bậc thang 3D thành khối hộp n × (n+1) × (n + 1/2) chứng minh Σk² = n(n+1)(2n+1)/6.',
    };
  }
  if (
    nameLow.includes('1/4 + 1/16') ||
    texLow.includes('\\frac{1}{4^k}') ||
    texLow.includes('\\frac{1}{4} + \\frac{1}{16}')
  ) {
    return {
      sandboxKind: 'fraction_3d',
      sandboxVariant: 'geometric_series_2d',
      defaultCamera: 'front',
      params: [
        { key: 'n', label: 'Số bước chia nhỏ n', min: 1, max: 7, step: 1, defaultValue: 5 },
        { key: 'mode', label: 'Chế độ chuỗi', min: 1, max: 1, step: 1, defaultValue: 1 },
      ],
      preset: { n: 5, mode: 1 },
      sandboxHint: 'Ba chuỗi đồng dạng 1/4 + 1/16 + 1/64 + ... lấp kín hình vuông đơn vị theo đúng 3 phần bằng nhau ⇒ tổng = 1/3!',
    };
  }
  if (
    nameLow.includes('1/2 + 1/4') ||
    nameLow.includes('lùi vô hạn') ||
    texLow.includes('\\frac{1}{2^k}') ||
    texLow.includes('\\frac{u_1}{1 - q}')
  ) {
    return {
      sandboxKind: 'fraction_3d',
      sandboxVariant: 'geometric_series_2d',
      defaultCamera: 'front',
      params: [
        { key: 'n', label: 'Số bước chia đôi n', min: 1, max: 8, step: 1, defaultValue: 6 },
        { key: 'mode', label: 'Chế độ chuỗi', min: 0, max: 0, step: 1, defaultValue: 0 },
      ],
      preset: { n: 6, mode: 0 },
      sandboxHint: 'Chia đôi liên tiếp hình vuông đơn vị 1×1: tổng 1/2 + 1/4 + 1/8 + ... hội tụ trực quan về đúng 1!',
    };
  }
  if (
    nameLow.includes('cavalieri') ||
    nameLow.includes('archimedes nón : cầu : trụ') ||
    nameLow.includes('thể tích hình cầu') ||
    nameLow.includes('diện tích mặt cầu') ||
    nameLow.includes('chỏm cầu')
  ) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'cavalieri_sphere',
      defaultCamera: '3d',
      params: [
        { key: 'r', label: 'Bán kính R', min: 1.4, max: 3.6, step: 0.2, defaultValue: 2.6 },
        { key: 'slicePct', label: 'Độ cao lát cắt h/R', min: 5, max: 95, step: 5, defaultValue: 55, unit: '%' },
      ],
      preset: { r: 2.6, slicePct: 55 },
      sandboxHint: 'Nguyên lý Cavalieri 3D: diện tích đĩa cắt bán cầu π(R² - h²) luôn khớp tuyệt đối với vành khăn Trụ khoét Nón!',
    };
  }
  if (
    nameLow.includes('quỹ tích') &&
    (lesson.id.includes('de-moivre') || lesson.id.includes('complex') || texLow.includes('|z'))
  ) {
    const locusMode = nameLow.includes('elip') ? 2 : nameLow.includes('trung trực') ? 1 : 0;
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'complex_loci_2d',
      defaultCamera: 'front',
      params: [
        { key: 'mode', label: 'Loại quỹ tích', min: locusMode, max: locusMode, step: 1, defaultValue: locusMode },
        { key: 'r', label: 'Bán kính / Bán trục', min: 1.0, max: 3.2, step: 0.2, defaultValue: 2.2 },
        { key: 'deg', label: 'Góc điểm chạy z', min: 0, max: 360, step: 5, defaultValue: 55, unit: '°' },
      ],
      preset: { mode: locusMode, r: 2.2, deg: 55 },
      sandboxHint: 'Kéo điểm phức z chạy dọc theo quỹ tích mặt phẳng phức (Đường tròn, Đường trung trực hoặc Elip)!',
    };
  }
  if (
    lesson.id === 'g10-alg-linear-prog' ||
    nameLow.includes('quy hoạch tuyến tính') ||
    nameLow.includes('đường đồng mức hàm mục tiêu')
  ) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'linear_prog_2d',
      defaultCamera: 'front',
      params: [
        { key: 'c1', label: 'Hệ số c₁ (F = c₁x + c₂y)', min: 1, max: 5, step: 0.5, defaultValue: 3 },
        { key: 'c2', label: 'Hệ số c₂ (F = c₁x + c₂y)', min: 1, max: 5, step: 0.5, defaultValue: 2 },
        { key: 'levelPct', label: 'Quét đường đồng mức (%)', min: 0, max: 100, step: 5, defaultValue: 90, unit: '%' },
      ],
      preset: { c1: 3, c2: 2, levelPct: 90 },
      sandboxHint: 'Quét đường đồng mức F = c₁x + c₂y qua miền đa giác lồi để kiểm chứng cực trị luôn đạt tại đỉnh!',
    };
  }
  if (nameLow.includes('định lý pick')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'pick_lattice_2d',
      defaultCamera: 'front',
      params: [
        { key: 'w', label: 'Đáy nguyên w', min: 2, max: 6, step: 1, defaultValue: 5 },
        { key: 'h', label: 'Chiều cao nguyên h', min: 2, max: 6, step: 1, defaultValue: 4 },
        { key: 'apexShift', label: 'Hoành độ đỉnh trên', min: 0, max: 6, step: 1, defaultValue: 2 },
      ],
      preset: { w: 5, h: 4, apexShift: 2 },
      sandboxHint: 'Đếm trực tiếp số điểm lưới trong I (xanh lá) và trên biên B (cam) để kiểm chứng S = I + B/2 - 1!',
    };
  }
  if (
    lesson.id === 'stem-linalg-eigen-svd' ||
    nameLow.includes('trị riêng') ||
    nameLow.includes('vectơ riêng') ||
    nameLow.includes('chéo hóa') ||
    nameLow.includes('cayley – hamilton') ||
    nameLow.includes('cayley-hamilton') ||
    nameLow.includes('giá trị suy biến')
  ) {
    return {
      sandboxKind: 'vector_3d',
      sandboxVariant: 'eigenvector_2d',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Phần tử a₁₁', min: -3, max: 4, step: 0.5, defaultValue: 2.5 },
        { key: 'b', label: 'Phần tử đối xứng b', min: -2, max: 2.5, step: 0.5, defaultValue: 1 },
        { key: 'd', label: 'Phần tử a₂₂', min: -2, max: 4, step: 0.5, defaultValue: 1.5 },
        { key: 'deg', label: 'Góc vectơ thử v', min: 0, max: 360, step: 2, defaultValue: 32, unit: '°' },
      ],
      preset: { a: 2.5, b: 1, d: 1.5, deg: 32 },
      sandboxHint: 'Xoay vectơ thử v (xanh) khớp trục riêng để ảnh Av (cam) nằm thẳng hàng với v (Av = λv)!',
    };
  }
  if (
    lesson.id === 'stem-calc-multivar-grad' ||
    nameLow.includes('gradient') ||
    nameLow.includes('hessian') ||
    nameLow.includes('nhân tử lagrange') ||
    nameLow.includes('bước học hội tụ')
  ) {
    return {
      sandboxKind: 'inequality_3d',
      sandboxVariant: 'gradient_descent_3d',
      defaultCamera: '3d',
      params: [
        { key: 'lr', label: 'Tốc độ học η', min: 0.05, max: 0.9, step: 0.05, defaultValue: 0.3 },
        { key: 'steps', label: 'Số bước lặp t', min: 1, max: 12, step: 1, defaultValue: 8 },
        { key: 'x0', label: 'Khởi tạo x₀', min: -2.4, max: 2.4, step: 0.2, defaultValue: 2.0 },
        { key: 'y0', label: 'Khởi tạo y₀', min: -2.4, max: 2.4, step: 0.2, defaultValue: 1.8 },
      ],
      preset: { lr: 0.3, steps: 8, x0: 2.0, y0: 1.8 },
      sandboxHint: 'Trượt tốc độ học η và số bước t để theo dõi quỹ đạo Gradient Descent x_{t+1} = x_t - η∇f(x_t) trên mặt cong 3D!',
    };
  }

  // =========================================================================
  // SECTION 0.5: NEW SPECIALIZED 4-GRAPH, 3-STROKE, ENTROPY, FOURIER & COMPENDIUM ROUTING
  // =========================================================================
  if (nameLow.includes('fourier') || nameLow.includes('epicycle')) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'fourier_epicycles_2d',
      defaultCamera: 'front',
      params: [
        { key: 'terms', label: 'Số họa âm lẻ N', min: 1, max: 13, step: 1, defaultValue: 5 },
        { key: 'phaseDeg', label: 'Góc pha quay', min: 0, max: 360, step: 10, defaultValue: 40, unit: '°' },
      ],
      preset: { terms: 5, phaseDeg: 40 },
      sandboxHint: 'Các vòng tròn Epicycle quay nối tiếp tổng hợp sóng Sin thành sóng vuông Fourier!',
    };
  }
  if (lesson.id === 'g12-calc-function-graphs-complete') {
    if (nameLow.includes('trùng phương')) {
      return {
        sandboxKind: 'function_3d',
        sandboxVariant: 'function_graphs_4_types',
        defaultCamera: 'front',
        params: [
          { key: 'mode', label: 'Dạng đồ thị', min: 1, max: 1, step: 1, defaultValue: 1 },
          { key: 'p', label: 'Tham số p (ab < 0)', min: -4.5, max: 2, step: 0.25, defaultValue: -2.5 },
          { key: 'q', label: 'Hệ số tự do q', min: -2, max: 3, step: 0.25, defaultValue: 1.5 },
        ],
        preset: { mode: 1, p: -2.5, q: 1.5 },
        sandboxHint: 'Hàm trùng phương bậc 4: kéo p ≈ -2.5 để thấy tam giác 3 cực trị A-B-C vuông cân (8a + b³ = 0)!',
      };
    }
    if (nameLow.includes('nhất biến')) {
      return {
        sandboxKind: 'function_3d',
        sandboxVariant: 'function_graphs_4_types',
        defaultCamera: 'front',
        params: [
          { key: 'mode', label: 'Dạng đồ thị', min: 2, max: 2, step: 1, defaultValue: 2 },
          { key: 'p', label: 'Tiệm cận ngang y = p', min: -2.5, max: 2.5, step: 0.25, defaultValue: 1.5 },
          { key: 'q', label: 'Hệ số tử q', min: -3, max: 3, step: 0.25, defaultValue: 1.0 },
        ],
        preset: { mode: 2, p: 1.5, q: 1.0 },
        sandboxHint: 'Hàm nhất biến (px+q)/(x-1): đường đỏ là TCĐ x=1, xanh lá là TCN y=p, điểm vàng là tâm đối xứng I!',
      };
    }
    if (nameLow.includes('tiệm cận xiên') || nameLow.includes('bậc 2/bậc 1')) {
      return {
        sandboxKind: 'function_3d',
        sandboxVariant: 'function_graphs_4_types',
        defaultCamera: 'front',
        params: [
          { key: 'mode', label: 'Dạng đồ thị', min: 3, max: 3, step: 1, defaultValue: 3 },
          { key: 'p', label: 'Dịch tiệm cận xiên p', min: -3, max: 3, step: 0.25, defaultValue: 0.5 },
          { key: 'q', label: 'Phần dư k', min: -2.5, max: 2.5, step: 0.25, defaultValue: 1.25 },
        ],
        preset: { mode: 3, p: 0.5, q: 1.25 },
        sandboxHint: 'Phân thức bậc 2/bậc 1: đường xanh lá là tiệm cận xiên y = 0.5x + n, cắt TCĐ tại tâm đối xứng I!',
      };
    }
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'function_graphs_4_types',
      defaultCamera: 'front',
      params: [
        { key: 'mode', label: 'Dạng đồ thị', min: 0, max: 0, step: 1, defaultValue: 0 },
        { key: 'p', label: 'Hệ số p (x³ + px + q)', min: -4.5, max: 2, step: 0.25, defaultValue: -3 },
        { key: 'q', label: 'Hệ số tự do q', min: -3, max: 3, step: 0.25, defaultValue: 0 },
      ],
      preset: { mode: 0, p: -3, q: 0 },
      sandboxHint: 'Đồ thị bậc 3: điểm tím là tâm uốn I, đường vàng nối trực tiếp 2 điểm cực trị CĐ-CT!',
    };
  }
  if (lesson.id === 'stem-prob-info-theory') {
    if (nameLow.includes('chuẩn') || nameLow.includes('clt') || nameLow.includes('khoảng tin cậy')) {
      return {
        sandboxKind: 'function_3d',
        sandboxVariant: 'entropy_normal_lab',
        defaultCamera: 'front',
        params: [
          { key: 'mode', label: 'Chế độ', min: 1, max: 1, step: 1, defaultValue: 1 },
          { key: 'zScore', label: 'Mốc ±zσ', min: 0.5, max: 3.0, step: 0.1, defaultValue: 1.96 },
        ],
        preset: { mode: 1, zScore: 1.96 },
        sandboxHint: 'Phân phối Chuẩn N(0,1): trượt z qua 1, 1.96, 2, 3 để kiểm chứng 68.3% – 95% – 99.7%!',
      };
    }
    if (nameLow.includes('poisson') || nameLow.includes('phân phối mũ')) {
      return {
        sandboxKind: 'blocks_3d',
        sandboxVariant: 'bernoulli_bars',
        defaultCamera: '3d',
        params: [
          { key: 'n', label: 'Số phép thử n', min: 4, max: 12, step: 1, defaultValue: 12 },
          { key: 'pProb', label: 'Xác suất hiếm p', min: 0.05, max: 0.5, step: 0.05, defaultValue: 0.15 },
          { key: 'kTarget', label: 'Mốc quan sát k', min: 0, max: 12, step: 1, defaultValue: 2 },
        ],
        preset: { n: 12, pProb: 0.15, kTarget: 2 },
        sandboxHint: 'Khi n lớn và p nhỏ, biểu đồ Nhị thức lệch trái tiến dần về phân phối Poisson(λ = np)!',
      };
    }
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'entropy_normal_lab',
      defaultCamera: 'front',
      params: [
        { key: 'mode', label: 'Chế độ', min: 0, max: 0, step: 1, defaultValue: 0 },
        { key: 'pProb', label: 'Xác suất p', min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.5 },
      ],
      preset: { mode: 0, pProb: 0.5 },
      sandboxHint: 'Đường cong Entropy nhị phân H_b(p): đạt đỉnh 1.000 bit đúng tại phân phối đều p = 0.5!',
    };
  }
  if (lesson.id === 'g11-geo-space-dist-classic') {
    if (nameLow.includes('chéo nhau')) {
      return {
        sandboxKind: 'vector_3d',
        sandboxVariant: 'skew_lines',
        defaultCamera: '3d',
        params: [
          { key: 'gapZ', label: 'Khoảng cách d(a, b)', min: 1.0, max: 4.0, step: 0.25, defaultValue: 2.5 },
          { key: 'skewDeg', label: 'Góc chéo nhau α', min: 20, max: 90, step: 5, defaultValue: 60, unit: '°' },
          { key: 'shiftX', label: 'Dịch trượt đường trên', min: -2, max: 2, step: 0.25, defaultValue: 0 },
        ],
        preset: { gapZ: 2.5, skewDeg: 60, shiftX: 0 },
        sandboxHint: 'Hai đường thẳng chéo nhau trong không gian 3D cùng đoạn vuông góc chung d(a, b)!',
      };
    }
    if (nameLow.includes('simson') || nameLow.includes('lăng trụ') || nameLow.includes('chóp đáy')) {
      return {
        sandboxKind: 'solid_3d',
        sandboxVariant: 'simson_ratio',
        defaultCamera: '3d',
        params: [
          { key: 'p', label: 'Tỉ số SA\'/SA', min: 0.2, max: 1.0, step: 0.1, defaultValue: 0.5 },
          { key: 'q', label: 'Tỉ số SB\'/SB', min: 0.2, max: 1.0, step: 0.1, defaultValue: 0.8 },
          { key: 'r', label: 'Tỉ số SC\'/SC', min: 0.2, max: 1.0, step: 0.1, defaultValue: 0.6 },
        ],
        preset: { p: 0.5, q: 0.8, r: 0.6 },
        sandboxHint: 'Cắt chóp tam giác theo tỉ số p, q, r để kiểm chứng tỉ số thể tích V\'/V = p · q · r!',
      };
    }
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'space_dist_3strokes_3d',
      defaultCamera: '3d',
      params: [
        { key: 'sa', label: 'Đường cao SA', min: 1.5, max: 4.5, step: 0.5, defaultValue: 3.0 },
        { key: 'ab', label: 'Cạnh đáy AB', min: 1.5, max: 4.5, step: 0.5, defaultValue: 3.0 },
        { key: 'ac', label: 'Cạnh đáy AC', min: 1.5, max: 4.5, step: 0.5, defaultValue: 3.0 },
      ],
      preset: { sa: 3.0, ab: 3.0, ac: 3.0 },
      sandboxHint: '3 nét kẻ 3D: AE⊥BC (xanh), SE (cam), AH⊥SE (đỏ) xác định đồng thời khoảng cách và góc nhị diện!',
    };
  }
  if (lesson.id === 'g11-geo-solids-complete') {
    if (nameLow.includes('lập phương') || nameLow.includes('hộp chữ nhật') || nameLow.includes('lăng trụ')) {
      return {
        sandboxKind: 'solid_3d',
        sandboxVariant: 'box_3d',
        defaultCamera: '3d',
        params: [
          { key: 'a', label: 'Chiều dài a', min: 1.5, max: 5.5, step: 0.5, defaultValue: 4 },
          { key: 'b', label: 'Chiều rộng b', min: 1.5, max: 5.5, step: 0.5, defaultValue: 3 },
          { key: 'c', label: 'Chiều cao c', min: 1.5, max: 5.5, step: 0.5, defaultValue: 2.5 },
        ],
        preset: { a: 4, b: 3, c: 2.5 },
        sandboxHint: 'Khối hộp chữ nhật / lập phương 3D: V = a·b·c, đường chéo d = √(a² + b² + c²).',
      };
    }
    if (nameLow.includes('cụt')) {
      return {
        sandboxKind: 'solid_3d',
        sandboxVariant: 'frustum_proof',
        defaultCamera: '3d',
        params: [
          { key: 'R', label: 'Bán kính đáy lớn R', min: 1.8, max: 3.5, step: 0.2, defaultValue: 2.8 },
          { key: 'r', label: 'Bán kính đáy nhỏ r', min: 0.6, max: 2.0, step: 0.2, defaultValue: 1.4 },
          { key: 'h', label: 'Chiều cao h', min: 1.5, max: 4.0, step: 0.25, defaultValue: 3.0 },
          { key: 'cutPct', label: 'Tách chóp trên (%)', min: 0, max: 100, step: 5, defaultValue: 55, unit: '%' },
        ],
        preset: { R: 2.8, r: 1.4, h: 3.0, cutPct: 55 },
        sandboxHint: 'Tách phần chóp trên ra khỏi khối cụt để kiểm chứng V_cụt = V_lớn - V_nhỏ!',
      };
    }
    if (nameLow.includes('tứ diện vuông')) {
      return {
        sandboxKind: 'solid_3d',
        sandboxVariant: 'space_dist_3strokes_3d',
        defaultCamera: '3d',
        params: [
          { key: 'sa', label: 'Cạnh OA', min: 1.5, max: 4.5, step: 0.5, defaultValue: 3.0 },
          { key: 'ab', label: 'Cạnh OB', min: 1.5, max: 4.5, step: 0.5, defaultValue: 3.0 },
          { key: 'ac', label: 'Cạnh OC', min: 1.5, max: 4.5, step: 0.5, defaultValue: 3.0 },
        ],
        preset: { sa: 3.0, ab: 3.0, ac: 3.0 },
        sandboxHint: 'Tứ diện vuông tại O: V = abc/6 và 1/h² = 1/a² + 1/b² + 1/c².',
      };
    }
    if (nameLow.includes('hình trụ') || nameLow.includes('hình nón')) {
      return {
        sandboxKind: 'solid_3d',
        sandboxVariant: 'cone_cylinder',
        defaultCamera: '3d',
        params: [
          { key: 'r', label: 'Bán kính đáy R', min: 1.2, max: 3.6, step: 0.2, defaultValue: 2.6 },
          { key: 'h', label: 'Chiều cao h', min: 1.5, max: 4.5, step: 0.25, defaultValue: 3.5 },
        ],
        preset: { r: 2.6, h: 3.5 },
        sandboxHint: 'Hình nón lồng trong hình trụ cùng đáy R và chiều cao h: V_nón = (1/3) V_trụ!',
      };
    }
    if (nameLow.includes('ngoại tiếp') || nameLow.includes('nội tiếp')) {
      return {
        sandboxKind: 'solid_3d',
        sandboxVariant: 'oxyz_sphere_plane',
        defaultCamera: '3d',
        params: [
          { key: 'r', label: 'Bán kính mặt cầu R', min: 1.5, max: 3.2, step: 0.25, defaultValue: 2.5 },
          { key: 'planeH', label: 'Khoảng cách d = h/2', min: 0, max: 2.75, step: 0.25, defaultValue: 1.25 },
        ],
        preset: { r: 2.5, planeH: 1.25 },
        sandboxHint: 'Mặt cầu ngoại tiếp đa diện: R² = R_đáy² + (h/2)².',
      };
    }
    if (nameLow.includes('mặt cầu') || nameLow.includes('khối cầu') || nameLow.includes('chỏm cầu') || nameLow.includes('đẳng chu 3d')) {
      return {
        sandboxKind: 'solid_3d',
        sandboxVariant: 'cavalieri_sphere',
        defaultCamera: '3d',
        params: [
          { key: 'r', label: 'Bán kính R', min: 1.4, max: 3.6, step: 0.2, defaultValue: 2.6 },
          { key: 'slicePct', label: 'Độ cao lát cắt h/R', min: 5, max: 95, step: 5, defaultValue: 55, unit: '%' },
        ],
        preset: { r: 2.6, slicePct: 55 },
        sandboxHint: 'Nguyên lý Cavalieri 3D cho thể tích hình cầu V = (4/3)πR³ và diện tích S = 4πR².',
      };
    }
    if (nameLow.includes('chóp') || nameLow.includes('tứ diện') || nameLow.includes('bát diện')) {
      return {
        sandboxKind: 'solid_3d',
        sandboxVariant: 'cube_three_pyramids',
        defaultCamera: '3d',
        params: [
          { key: 'a', label: 'Cạnh a', min: 2, max: 5, step: 0.25, defaultValue: 3.5 },
          { key: 'explode', label: 'Tách 3 chóp (%)', min: 0, max: 100, step: 5, defaultValue: 55, unit: '%' },
        ],
        preset: { a: 3.5, explode: 55 },
        sandboxHint: 'Khối lập phương tách thành 3 khối chóp bằng nhau chứng minh V_chóp = (1/3) S_đáy · h!',
      };
    }
  }
  if (lesson.id === 'g12-geo-oxyz-complete') {
    if (nameLow.includes('mặt cầu') || nameLow.includes('giao tuyến (p) cắt (s)')) {
      return {
        sandboxKind: 'solid_3d',
        sandboxVariant: 'oxyz_sphere_plane',
        defaultCamera: '3d',
        params: [
          { key: 'r', label: 'Bán kính cầu R', min: 1.5, max: 3.2, step: 0.25, defaultValue: 2.5 },
          { key: 'planeH', label: 'Khoảng cách d(I,(P))', min: 0, max: 3.2, step: 0.25, defaultValue: 1.5 },
        ],
        preset: { r: 2.5, planeH: 1.5 },
        sandboxHint: 'Mặt phẳng (P) cắt mặt cầu (S) theo giao tuyến bán kính r = √(R² - d²); chạm đúng d = R thì tiếp xúc!',
      };
    }
    if (nameLow.includes('mặt phẳng') && !nameLow.includes('đường thẳng và mặt phẳng')) {
      return {
        sandboxKind: 'solid_3d',
        sandboxVariant: 'oxyz_point_plane',
        defaultCamera: '3d',
        params: [
          { key: 'x0', label: 'Hoành độ x₀', min: -3, max: 3, step: 0.5, defaultValue: 2 },
          { key: 'y0', label: 'Tung độ y₀', min: -3, max: 3, step: 0.5, defaultValue: 1.5 },
          { key: 'z0', label: 'Cao độ z₀', min: -1, max: 4, step: 0.5, defaultValue: 3.0 },
          { key: 'planeD', label: 'Cao độ mặt phẳng', min: -1, max: 2.5, step: 0.5, defaultValue: 1.0 },
        ],
        preset: { x0: 2, y0: 1.5, z0: 3.0, planeD: 1.0 },
        sandboxHint: 'Hạ vuông góc từ điểm M(x₀, y₀, z₀) xuống mặt phẳng (P) trong Oxyz.',
      };
    }
    if (nameLow.includes('chéo nhau') || nameLow.includes('2 đường thẳng') || nameLow.includes('đường thẳng và mặt phẳng')) {
      return {
        sandboxKind: 'vector_3d',
        sandboxVariant: 'skew_lines',
        defaultCamera: '3d',
        params: [
          { key: 'gapZ', label: 'Khoảng cách d', min: 1.0, max: 4.0, step: 0.25, defaultValue: 2.5 },
          { key: 'skewDeg', label: 'Góc hai đường thẳng', min: 15, max: 90, step: 5, defaultValue: 60, unit: '°' },
          { key: 'shiftX', label: 'Dịch chuyển x', min: -2, max: 2, step: 0.25, defaultValue: 0 },
        ],
        preset: { gapZ: 2.5, skewDeg: 60, shiftX: 0 },
        sandboxHint: 'Quan sát hai đường thẳng chéo nhau, góc giữa chúng và đoạn vuông góc chung trong Oxyz!',
      };
    }
    if (nameLow.includes('tích vô hướng')) {
      return {
        sandboxKind: 'vector_3d',
        sandboxVariant: 'dot_2d',
        defaultCamera: 'front',
        params: [
          { key: 'ux', label: 'u_x', min: -4, max: 4, step: 0.5, defaultValue: 3.5 },
          { key: 'uy', label: 'u_y', min: -4, max: 4, step: 0.5, defaultValue: 0.5 },
          { key: 'vx', label: 'v_x', min: -4, max: 4, step: 0.5, defaultValue: 2 },
          { key: 'vy', label: 'v_y', min: -4, max: 4, step: 0.5, defaultValue: 3 },
        ],
        preset: { ux: 3.5, uy: 0.5, vx: 2, vy: 3 },
        sandboxHint: 'Tích vô hướng u·v = |u||v|cos φ: bằng 0 khi hai vectơ vuông góc 90°!',
      };
    }
  }
  if (lesson.id === 'g10-geo-oxy-conics-complete') {
    if (nameLow.includes('hypebol') || nameLow.includes('đường chuẩn')) {
      return {
        sandboxKind: 'solid_3d',
        sandboxVariant: 'conic_sections_3d',
        defaultCamera: '3d',
        params: [
          { key: 'tiltDeg', label: 'Góc nghiêng mặt cắt', min: 0, max: 80, step: 5, defaultValue: 68, unit: '°' },
          { key: 'planeY', label: 'Cao độ mặt cắt', min: 0.4, max: 2.2, step: 0.2, defaultValue: 1.2 },
        ],
        preset: { tiltDeg: 68, planeY: 1.2 },
        sandboxHint: 'Cắt mặt nón đôi 3D: <45° cho Elip, =45° cho Parabol, >45° cho Hypebol 2 nhánh!',
      };
    }
    if (nameLow.includes('elip')) {
      return {
        sandboxKind: 'circle_3d',
        sandboxVariant: 'ellipse',
        defaultCamera: 'front',
        params: [
          { key: 'a', label: 'Bán trục lớn a', min: 2.5, max: 4.5, step: 0.25, defaultValue: 3.8 },
          { key: 'b', label: 'Bán trục nhỏ b', min: 1.2, max: 3.5, step: 0.25, defaultValue: 2.4 },
          { key: 'tDeg', label: 'Góc điểm M trên Elip', min: 0, max: 360, step: 10, defaultValue: 50, unit: '°' },
        ],
        preset: { a: 3.8, b: 2.4, tDeg: 50 },
        sandboxHint: 'Elip chính tắc: tổng khoảng cách tới hai tiêu điểm MF₁ + MF₂ = 2a không đổi!',
      };
    }
    if (nameLow.includes('parabol')) {
      return {
        sandboxKind: 'function_3d',
        sandboxVariant: 'quadratic',
        defaultCamera: 'front',
        params: [
          { key: 'a', label: 'Hệ số a', min: -2, max: 2, step: 0.25, defaultValue: 0.75 },
          { key: 'b', label: 'Hệ số b', min: -3, max: 3, step: 0.5, defaultValue: 0 },
          { key: 'c', label: 'Hệ số c', min: -3, max: 3, step: 0.5, defaultValue: -1 },
        ],
        preset: { a: 0.75, b: 0, c: -1 },
        sandboxHint: 'Đồ thị Parabol với trục đối xứng và đỉnh cực trị.',
      };
    }
    if (nameLow.includes('đường tròn')) {
      return {
        sandboxKind: 'circle_3d',
        sandboxVariant: 'circle_proof',
        defaultCamera: 'top',
        params: [
          { key: 'r', label: 'Bán kính R', min: 1.5, max: 3.5, step: 0.25, defaultValue: 2.5 },
          { key: 'slices', label: 'Số múi chia', min: 8, max: 24, step: 2, defaultValue: 16 },
          { key: 'unfold', label: 'Trải múi (%)', min: 0, max: 100, step: 5, defaultValue: 0, unit: '%' },
        ],
        preset: { r: 2.5, slices: 16, unfold: 0 },
        sandboxHint: 'Đường tròn tọa độ (x-a)² + (y-b)² = R².',
      };
    }
    if (nameLow.includes('đường thẳng') || nameLow.includes('đoạn chắn')) {
      return {
        sandboxKind: 'function_3d',
        sandboxVariant: 'linear',
        defaultCamera: 'front',
        params: [
          { key: 'a', label: 'Hệ số góc k', min: -3, max: 3, step: 0.25, defaultValue: 1.25 },
          { key: 'b', label: 'Tung độ gốc b', min: -3, max: 3, step: 0.5, defaultValue: 1.0 },
          { key: 'x0', label: 'Điểm M(x₀; y₀)', min: -3, max: 3, step: 0.5, defaultValue: 1.5 },
        ],
        preset: { a: 1.25, b: 1.0, x0: 1.5 },
        sandboxHint: 'Đường thẳng trong mặt phẳng Oxy cùng điểm M di chuyển trên đường.',
      };
    }
  }
  if (lesson.id === 'g8-geo-quadrilaterals-complete') {
    if (nameLow.includes('hình thang') || nameLow.includes('trung điểm 2 đường chéo')) {
      return {
        sandboxKind: 'polygon_3d',
        sandboxVariant: 'trapezoid_proof',
        defaultCamera: 'top',
        params: [
          { key: 'a', label: 'Đáy lớn a', min: 4, max: 9, step: 0.5, defaultValue: 7 },
          { key: 'b', label: 'Đáy nhỏ b', min: 2, max: 6, step: 0.5, defaultValue: 4 },
          { key: 'h', label: 'Chiều cao h', min: 2, max: 6, step: 0.5, defaultValue: 4 },
          { key: 'flipCopy', label: 'Ghép đôi (%)', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
        ],
        preset: { a: 7, b: 4, h: 4, flipCopy: 65 },
        sandboxHint: 'Nhân đôi hình thang tạo hình bình hành đáy (a+b) chứng minh S = (a+b)h/2!',
      };
    }
    if (nameLow.includes('bình hành')) {
      return {
        sandboxKind: 'polygon_3d',
        sandboxVariant: 'parallelogram_cut',
        defaultCamera: 'top',
        params: [
          { key: 'a', label: 'Cạnh đáy a', min: 3, max: 8, step: 0.5, defaultValue: 6 },
          { key: 'h', label: 'Chiều cao h', min: 2, max: 6, step: 0.5, defaultValue: 4 },
          { key: 'shift', label: 'Trượt tam giác cắt (%)', min: 0, max: 100, step: 5, defaultValue: 70, unit: '%' },
        ],
        preset: { a: 6, h: 4, shift: 70 },
        sandboxHint: 'Cắt tam giác vuông bên trái trượt sang phải biến hình bình hành thành hình chữ nhật S = a·h!',
      };
    }
    if (nameLow.includes('hình thoi') || nameLow.includes('2 đường chéo vuông góc')) {
      return {
        sandboxKind: 'polygon_3d',
        sandboxVariant: 'rhombus_proof',
        defaultCamera: 'top',
        params: [
          { key: 'd1', label: 'Đường chéo d₁', min: 3, max: 9, step: 0.5, defaultValue: 6 },
          { key: 'd2', label: 'Đường chéo d₂', min: 2, max: 7, step: 0.5, defaultValue: 4 },
          { key: 'foldPct', label: 'Gấp ghép thành HCN (%)', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
        ],
        preset: { d1: 6, d2: 4, foldPct: 65 },
        sandboxHint: 'Tứ giác hai đường chéo vuông góc / Hình thoi: ghép 4 tam giác vuông thành HCN chứng minh S = d₁·d₂/2!',
      };
    }
    if (nameLow.includes('nội tiếp') || nameLow.includes('brahmagupta') || nameLow.includes('pitot')) {
      return {
        sandboxKind: 'circle_3d',
        sandboxVariant: 'ptolemy',
        defaultCamera: 'top',
        params: [
          { key: 'angA', label: 'Góc đỉnh A', min: 10, max: 80, step: 5, defaultValue: 35, unit: '°' },
          { key: 'angB', label: 'Góc đỉnh B', min: 95, max: 165, step: 5, defaultValue: 125, unit: '°' },
          { key: 'angC', label: 'Góc đỉnh C', min: 185, max: 255, step: 5, defaultValue: 220, unit: '°' },
          { key: 'angD', label: 'Góc đỉnh D', min: 275, max: 345, step: 5, defaultValue: 300, unit: '°' },
        ],
        preset: { angA: 35, angB: 125, angC: 220, angD: 300 },
        sandboxHint: 'Tứ giác nội tiếp đường tròn: tổng 2 góc đối = 180° và AC·BD = AB·CD + AD·BC!',
      };
    }
    if (nameLow.includes('đa giác đều')) {
      return {
        sandboxKind: 'polygon_3d',
        sandboxVariant: 'regular_polygon',
        defaultCamera: 'top',
        params: [
          { key: 'sides', label: 'Số cạnh n', min: 3, max: 10, step: 1, defaultValue: 6 },
          { key: 'size', label: 'Bán kính R', min: 2, max: 4, step: 0.25, defaultValue: 3 },
          { key: 'rotDeg', label: 'Góc xoay', min: 0, max: 90, step: 5, defaultValue: 0, unit: '°' },
        ],
        preset: { sides: 6, size: 3, rotDeg: 0 },
        sandboxHint: 'Đa giác đều n cạnh: tổng góc trong (n-2)·180° và diện tích n·(1/2)R² sin(360°/n)!',
      };
    }
  }
  if (lesson.id === 'g9-geo-triangle-centers-complete') {
    if (nameLow.includes('9 điểm') || nameLow.includes('feuerbach')) {
      return {
        sandboxKind: 'circle_3d',
        sandboxVariant: 'nine_point_circle_3d',
        defaultCamera: 'front',
        params: [
          { key: 'aDeg', label: 'Vị trí đỉnh A trên (O)', min: 45, max: 155, step: 5, defaultValue: 110, unit: '°' },
        ],
        preset: { aDeg: 110 },
        sandboxHint: 'Đường tròn 9 điểm Euler đi qua 3 trung điểm cạnh, 3 chân đường cao và 3 trung điểm nối trực tâm H!',
      };
    }
    if (nameLow.includes('euler') || nameLow.includes('trực tâm') || nameLow.includes('ngoại tiếp') || nameLow.includes('carnot')) {
      return {
        sandboxKind: 'polygon_3d',
        sandboxVariant: 'euler_line',
        defaultCamera: 'top',
        params: [
          { key: 'shiftA', label: 'Dịch đỉnh A ngang', min: -2.5, max: 2.5, step: 0.25, defaultValue: 1.4 },
          { key: 'heightA', label: 'Chiều cao đỉnh A', min: 3.0, max: 5.5, step: 0.25, defaultValue: 4.5 },
        ],
        preset: { shiftA: 1.4, heightA: 4.5 },
        sandboxHint: 'Đường thẳng Euler: O, G, H luôn thẳng hàng với vectơ OH = 3·OG!',
      };
    }
  }
  if (lesson.id === 'g11-calc-limits-table') {
    if (nameLow.includes('lượng giác chuẩn') || nameLow.includes('1 - cos x')) {
      return {
        sandboxKind: 'circle_3d',
        sandboxVariant: 'squeeze_sinx',
        defaultCamera: 'top',
        params: [
          { key: 'xRad', label: 'Góc cung x (rad)', min: 0.1, max: 1.3, step: 0.05, defaultValue: 0.55 },
        ],
        preset: { xRad: 0.55 },
        sandboxHint: 'Định lý Kẹp hình học: sin x < x < tan x ⇒ lim(sin x / x) = 1 khi x → 0!',
      };
    }
    if (nameLow.includes('maclaurin') || nameLow.includes('vô cùng bé')) {
      return {
        sandboxKind: 'function_3d',
        sandboxVariant: 'taylor_approx_3d',
        defaultCamera: 'front',
        params: [
          { key: 'deg', label: 'Bậc đa thức Maclaurin', min: 1, max: 7, step: 2, defaultValue: 5 },
        ],
        preset: { deg: 5 },
        sandboxHint: 'Tăng bậc đa thức Taylor/Maclaurin để thấy đường cong áp sát sin x quanh x = 0!',
      };
    }
    if (nameLow.includes('số e') || nameLow.includes('hàm mũ') || nameLow.includes('logarit') || nameLow.includes('1^∞')) {
      return {
        sandboxKind: 'function_3d',
        sandboxVariant: 'exp_log',
        defaultCamera: 'front',
        params: [
          { key: 'base', label: 'Cơ số a (e ≈ 2.72)', min: 1.5, max: 3.5, step: 0.1, defaultValue: 2.7 },
          { key: 'x0', label: 'Điểm khảo sát x₀', min: 0.2, max: 3.0, step: 0.1, defaultValue: 1.0 },
        ],
        preset: { base: 2.7, x0: 1.0 },
        sandboxHint: 'Đồ thị eˣ và ln x đối xứng qua y = x: tiếp tuyến tại gốc cho (eˣ - 1)/x → 1 và ln(1+x)/x → 1!',
      };
    }
    if (nameLow.includes('cấp số nhân vô hạn')) {
      return {
        sandboxKind: 'fraction_3d',
        sandboxVariant: 'geometric_series_2d',
        defaultCamera: 'front',
        params: [
          { key: 'n', label: 'Số bước chia đôi n', min: 1, max: 8, step: 1, defaultValue: 6 },
          { key: 'mode', label: 'Chế độ', min: 0, max: 0, step: 1, defaultValue: 0 },
        ],
        preset: { n: 6, mode: 0 },
        sandboxHint: 'Chuỗi hình học lùi vô hạn |q| < 1 hội tụ trực quan trên hình vuông đơn vị!',
      };
    }
  }

  // =========================================================================
  // SECTION A: ELEMENTARY MOTION, SOLIDS, & 2D POLYGON / CIRCLE LABS
  // =========================================================================
  if (nameLow.includes('cùng chiều') || nameLow.includes('đuổi kịp')) {
    return {
      sandboxKind: 'motion_3d',
      sandboxVariant: 'two_cars_chase',
      defaultCamera: '3d',
      params: [
        { key: 'gap', label: 'Khoảng cách ban đầu S', min: 10, max: 100, step: 5, defaultValue: 40, unit: 'km' },
        { key: 'v1', label: 'Vận tốc xe sau v₁', min: 30, max: 100, step: 5, defaultValue: 60, unit: 'km/h' },
        { key: 'v2', label: 'Vận tốc xe trước v₂', min: 15, max: 70, step: 5, defaultValue: 40, unit: 'km/h' },
        { key: 'progress', label: 'Tiến trình đuổi kịp', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
      ],
      preset: { gap: 40, v1: 60, v2: 40, progress: 65 },
      sandboxHint: 'Hai xe đi cùng chiều: xe xanh dương chạy nhanh hơn đuổi kịp xe xanh lá sau t = S / (v₁ - v₂).',
    };
  }
  if (nameLow.includes('ngược chiều') || nameLow.includes('gặp nhau')) {
    return {
      sandboxKind: 'motion_3d',
      sandboxVariant: 'two_cars_meet',
      defaultCamera: '3d',
      params: [
        { key: 'dist', label: 'Quãng đường AB', min: 60, max: 360, step: 20, defaultValue: 180, unit: 'km' },
        { key: 'v1', label: 'Vận tốc xe A (v₁)', min: 20, max: 80, step: 5, defaultValue: 40, unit: 'km/h' },
        { key: 'v2', label: 'Vận tốc xe B (v₂)', min: 20, max: 80, step: 5, defaultValue: 50, unit: 'km/h' },
        { key: 'progress', label: 'Tiến trình gặp nhau', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
      ],
      preset: { dist: 180, v1: 40, v2: 50, progress: 65 },
      sandboxHint: 'Hai xe đi ngược chiều: mỗi giờ hai xe tiến gần nhau (v₁ + v₂) km → t_gặp = S / (v₁ + v₂).',
    };
  }
  if (nameLow.includes('dòng nước') || nameLow.includes('xuôi') || nameLow.includes('ngược dòng')) {
    return {
      sandboxKind: 'motion_3d',
      sandboxVariant: 'river_current',
      defaultCamera: '3d',
      params: [
        { key: 'vBoat', label: 'Vận tốc thực của thuyền', min: 10, max: 40, step: 2, defaultValue: 20, unit: 'km/h' },
        { key: 'vWater', label: 'Vận tốc dòng nước', min: 1, max: 12, step: 1, defaultValue: 4, unit: 'km/h' },
        { key: 'progress', label: 'Tiến trình di chuyển', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
      ],
      preset: { vBoat: 20, vWater: 4, progress: 65 },
      sandboxHint: 'So sánh thuyền xuôi dòng (xanh) và thuyền ngược dòng (đỏ) trên cùng dòng nước chảy.',
    };
  }
  if (nameLow.includes('chuyển động đều')) {
    return {
      sandboxKind: 'motion_3d',
      sandboxVariant: 'single_car',
      defaultCamera: '3d',
      params: [
        { key: 'v', label: 'Vận tốc v', min: 20, max: 100, step: 5, defaultValue: 50, unit: 'km/h' },
        { key: 't', label: 'Thời gian t', min: 1, max: 6, step: 0.5, defaultValue: 2.5, unit: 'giờ' },
        { key: 'progress', label: 'Tiến trình xe chạy', min: 0, max: 100, step: 5, defaultValue: 70, unit: '%' },
      ],
      preset: { v: 50, t: 2.5, progress: 70 },
      sandboxHint: 'Chuyển động đều 1 xe: S = v × t. Bấm Mô Phỏng Động để xem xe chạy theo thời gian.',
    };
  }

  // Frustum MUST come before Cone / Pyramid!
  if (nameLow.includes('chóp cụt') || nameLow.includes('nón cụt')) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'frustum_proof',
      defaultCamera: '3d',
      params: [
        { key: 'R', label: 'Bán kính đáy lớn R', min: 1.5, max: 3.2, step: 0.2, defaultValue: 2.4 },
        { key: 'r', label: 'Bán kính đáy nhỏ r', min: 0.5, max: 1.6, step: 0.1, defaultValue: 1.1 },
        { key: 'h', label: 'Chiều cao h', min: 1.2, max: 3.6, step: 0.2, defaultValue: 2.4 },
        { key: 'cutPct', label: 'Tách chóp cắt bỏ', min: 0, max: 100, step: 5, defaultValue: 55, unit: '%' },
      ],
      preset: { R: 2.4, r: 1.1, h: 2.4, cutPct: 55 },
      sandboxHint: 'Khối cụt 3D là hiệu của chóp/nón lớn trừ đi chóp/nón đỉnh đồng dạng phía trên.',
    };
  }
  if (nameLow.includes('hình lập phương') && (lesson.id === 'g5-geo-box-3d' || lesson.id === 'g11-geo-solids-complete')) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'box_3d',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Cạnh lập phương a', min: 1, max: 6, step: 1, defaultValue: 3 },
        { key: 'b', label: 'Cạnh b', min: 1, max: 6, step: 1, defaultValue: 3 },
        { key: 'c', label: 'Cạnh c', min: 1, max: 6, step: 1, defaultValue: 3 },
      ],
      preset: { a: 3, b: 3, c: 3 },
      sandboxHint: 'Hình lập phương 3D có 3 kích thước bằng nhau (a = b = c): S_xq = 4a², S_tp = 6a², V = a³.',
    };
  }
  if (nameLow.includes('chỏm cầu')) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'oxyz_sphere_plane',
      defaultCamera: '3d',
      params: [
        { key: 'r', label: 'Bán kính mặt cầu R', min: 1.5, max: 3.0, step: 0.25, defaultValue: 2.5 },
        { key: 'planeH', label: 'Khoảng cách cắt d', min: 0.25, max: 2.25, step: 0.25, defaultValue: 1.25 },
      ],
      preset: { r: 2.5, planeH: 1.25 },
      sandboxHint: 'Mặt phẳng cắt mặt cầu bán kính R tạo thành chỏm cầu chiều cao h = R - d.',
    };
  }
  if (nameLow.includes('hình trụ') || nameLow.includes('hình nón') || (nameLow.includes('hình cầu') && !hay.includes('(x-'))) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'cone_cylinder',
      defaultCamera: '3d',
      params: [
        { key: 'r', label: 'Bán kính đáy r', min: 1.0, max: 2.5, step: 0.25, defaultValue: 1.75 },
        { key: 'h', label: 'Chiều cao h', min: 1.5, max: 4.0, step: 0.25, defaultValue: 3.0 },
      ],
      preset: { r: 1.75, h: 3.0 },
      sandboxHint: 'So sánh trực quan 3D hình nón nội tiếp hình trụ cùng đáy cùng chiều cao (V_nón = 1/3 V_trụ).',
    };
  }
  if (nameLow.includes('lục giác đều')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'regular_polygon',
      defaultCamera: 'top',
      params: [
        { key: 'sides', label: 'Số cạnh', min: 6, max: 6, step: 1, defaultValue: 6 },
        { key: 'size', label: 'Cạnh a', min: 1.5, max: 4, step: 0.5, defaultValue: 3 },
        { key: 'rotDeg', label: 'Góc xoay', min: 0, max: 60, step: 10, defaultValue: 0, unit: '°' },
      ],
      preset: { sides: 6, size: 3, rotDeg: 0 },
      sandboxHint: 'Lục giác đều 2D phẳng gồm 6 đỉnh, 6 cạnh bằng nhau và 6 tam giác đều chung tâm.',
    };
  }
  if (nameLow.includes('đa giác n cạnh') || nameLow.includes('góc trong đa giác')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'regular_polygon',
      defaultCamera: 'top',
      params: [
        { key: 'sides', label: 'Số cạnh n', min: 3, max: 8, step: 1, defaultValue: 5 },
        { key: 'size', label: 'Bán kính R', min: 1.5, max: 4, step: 0.5, defaultValue: 3 },
        { key: 'rotDeg', label: 'Góc xoay', min: 0, max: 90, step: 15, defaultValue: 0, unit: '°' },
      ],
      preset: { sides: 5, size: 3, rotDeg: 0 },
      sandboxHint: 'Đổi số cạnh n từ 3 đến 8 để kiểm chứng số đỉnh, số đường chéo và tổng góc trong (n-2)·180°.',
    };
  }
  if (nameLow.includes('đường gấp khúc')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'polyline',
      defaultCamera: 'front',
      params: [
        { key: 'ab', label: 'Đoạn AB', min: 2, max: 10, step: 1, defaultValue: 4, unit: 'cm' },
        { key: 'bc', label: 'Đoạn BC', min: 2, max: 10, step: 1, defaultValue: 6, unit: 'cm' },
        { key: 'cd', label: 'Đoạn CD', min: 2, max: 10, step: 1, defaultValue: 5, unit: 'cm' },
      ],
      preset: { ab: 4, bc: 6, cd: 5 },
      sandboxHint: 'Đường gấp khúc 2D phẳng nối 4 điểm A, B, C, D: L = AB + BC + CD.',
    };
  }
  // Pigeonhole ONLY for Pigeonhole / Dirichlet Principle (NOT Dirichlet Convolution or Primes in AP!)
  if (
    nameLow.includes('chuồng') ||
    (nameLow.includes('dirichlet') &&
      !nameLow.includes('tích chập') &&
      !nameLow.includes('cấp số cộng') &&
      !lesson.id.includes('arithmetic-functions'))
  ) {
    return {
      sandboxKind: 'number_theory_3d',
      sandboxVariant: 'pigeonhole',
      defaultCamera: '3d',
      params: [
        { key: 'n', label: 'Số đối tượng N', min: 4, max: 15, step: 1, defaultValue: 10 },
        { key: 'k', label: 'Số chuồng k', min: 2, max: 5, step: 1, defaultValue: 3 },
      ],
      preset: { n: 10, k: 3 },
      sandboxHint: 'Nguyên lý Dirichlet 3D: luôn có ít nhất 1 chuồng chứa từ ⌈N/k⌉ quả bóng trở lên!',
    };
  }
  if (
    lesson.sandboxKind !== 'solid_3d' &&
    (nameLow.includes('thales') || nameLow.includes('đồng dạng')) &&
    !nameLow.includes('thể tích') &&
    !nameLow.includes('không gian') &&
    !lesson.id.includes('simson-ratio')
  ) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'thales',
      defaultCamera: 'top',
      params: [
        { key: 'ratio', label: 'Tỉ số k = AM/AB', min: 0.25, max: 0.85, step: 0.05, defaultValue: 0.5 },
        { key: 'baseBC', label: 'Đáy BC', min: 4, max: 12, step: 1, defaultValue: 8 },
      ],
      preset: { ratio: 0.5, baseBC: 8 },
      sandboxHint: 'Định lý Thales 2D: MN // BC tạo tam giác đồng dạng tỉ số k và tỉ số diện tích k².',
    };
  }
  if (nameLow.includes('tiếp tuyến và dây cung') || nameLow.includes('tiếp tuyến – dây cung') || nameLow.includes('góc có đỉnh')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'tangent_chord',
      defaultCamera: 'top',
      params: [
        { key: 'deg', label: 'Số đo cung AB', min: 40, max: 160, step: 10, defaultValue: 100, unit: '°' },
        { key: 'r', label: 'Bán kính R', min: 2.0, max: 3.4, step: 0.2, defaultValue: 2.8 },
      ],
      preset: { deg: 100, r: 2.8 },
      sandboxHint: 'Góc tạo bởi tia tiếp tuyến và dây cung bằng nửa số đo cung bị chắn.',
    };
  }
  if (nameLow.includes('ptolemy') || nameLow.includes('casey')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'ptolemy',
      defaultCamera: 'top',
      params: [
        { key: 'angA', label: 'Góc đỉnh A', min: 15, max: 75, step: 5, defaultValue: 35, unit: '°' },
        { key: 'angB', label: 'Góc đỉnh B', min: 95, max: 165, step: 5, defaultValue: 125, unit: '°' },
      ],
      preset: { angA: 35, angB: 125 },
      sandboxHint: 'Định lý Ptolemy 2D: AC·BD = AB·CD + BC·AD trên tứ giác nội tiếp.',
    };
  }

  // Exact 2D Perimeter / Area / Shape Labs
  if (nameLow.includes('diện tích tam giác cơ bản')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'triangle_proof',
      defaultCamera: 'top',
      params: [
        { key: 'a', label: 'Đáy a', min: 3, max: 10, step: 1, defaultValue: 8, unit: 'cm' },
        { key: 'h', label: 'Chiều cao h', min: 2, max: 7, step: 0.5, defaultValue: 5, unit: 'cm' },
        { key: 'apexOffset', label: 'Độ lệch đỉnh', min: -3, max: 3, step: 0.5, defaultValue: 0 },
        { key: 'flipCopy', label: 'Ghép nhân đôi', min: 0, max: 100, step: 5, defaultValue: 100, unit: '%' },
      ],
      preset: { a: 8, h: 5, apexOffset: 0, flipCopy: 100 },
      sandboxHint: 'Xoay bản sao vàng 180° quanh trung điểm M của AC ghép khít thành Hình bình hành a × h ⇒ S = a·h / 2.',
    };
  }
  if (nameLow.includes('diện tích tam giác vuông') && nameLow.includes('đường cao')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'triangle_proof',
      defaultCamera: 'top',
      params: [
        { key: 'a', label: 'Cạnh góc vuông đáy a', min: 3, max: 10, step: 1, defaultValue: 6, unit: 'cm' },
        { key: 'h', label: 'Cạnh góc vuông cao b', min: 2, max: 7, step: 0.5, defaultValue: 4, unit: 'cm' },
        { key: 'apexOffset', label: 'Độ lệch đỉnh', min: -5, max: 5, step: 0.5, defaultValue: -3 },
        { key: 'flipCopy', label: 'Ghép thành HCN', min: 0, max: 100, step: 5, defaultValue: 100, unit: '%' },
      ],
      preset: { a: 6, h: 4, apexOffset: -3, flipCopy: 100 },
      sandboxHint: 'Tam giác vuông ghép nhân đôi tạo đúng Hình chữ nhật kích thước a × b ⇒ S = (a × b) / 2 = (c × h) / 2.',
    };
  }
  if (nameLow.includes('nửa hình tròn') || nameLow.includes('bán nguyệt')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'circle_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'r', label: 'Bán kính r', min: 1.0, max: 2.6, step: 0.1, defaultValue: 2.0 },
        { key: 'mode', label: 'Chế độ', min: 1, max: 1, step: 1, defaultValue: 1 },
      ],
      preset: { r: 2.0, mode: 1 },
      sandboxHint: 'Mô phỏng 2D phẳng chu vi nửa hình tròn: cung πr (xanh) + đường kính 2r (đỏ).',
    };
  }
  if (
    (nameLow.includes('1/4 hình tròn') || nameLow.includes('góc phần tư')) &&
    !nameLow.includes('dấu') &&
    !lesson.id.includes('trig')
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'circle_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'r', label: 'Bán kính r', min: 1.0, max: 2.6, step: 0.1, defaultValue: 2.1 },
        { key: 'mode', label: 'Chế độ', min: 2, max: 2, step: 1, defaultValue: 2 },
      ],
      preset: { r: 2.1, mode: 2 },
      sandboxHint: 'Mô phỏng 2D phẳng chu vi góc phần tư: cung πr/2 (xanh) + 2 bán kính (đỏ).',
    };
  }
  if (
    (nameLow.includes('vành khăn') || nameLow.includes('annulus')) &&
    !nameLow.includes('thể tích') &&
    !nameLow.includes('tròn xoay') &&
    !isCalcLesson
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'circle_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'r', label: 'Bán kính ngoài R', min: 1.4, max: 2.6, step: 0.1, defaultValue: 2.2 },
        { key: 'rIn', label: 'Bán kính trong r', min: 0.5, max: 1.8, step: 0.1, defaultValue: 1.2 },
        { key: 'mode', label: 'Chế độ', min: 3, max: 3, step: 1, defaultValue: 3 },
      ],
      preset: { r: 2.2, rIn: 1.2, mode: 3 },
      sandboxHint: 'Hình vành khăn 2D phẳng: S = π(R² - r²), tổng chu vi 2 biên = 2π(R + r).',
    };
  }
  if (nameLow.includes('bóc vỏ đồng tâm')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'circle_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'r', label: 'Bán kính R', min: 1.0, max: 2.6, step: 0.1, defaultValue: 2.0 },
        { key: 'mode', label: 'Chế độ', min: 4, max: 4, step: 1, defaultValue: 4 },
      ],
      preset: { r: 2.0, mode: 4 },
      sandboxHint: 'Trải các vòng đồng tâm thành tam giác đáy 2πR, cao R để chứng minh S = πR².',
    };
  }
  if (
    !isCalcLesson &&
    !nameLow.includes('chỏm cầu') &&
    !nameLow.includes('hình trụ') &&
    !nameLow.includes('diện tích mặt') &&
    ((nameLow.includes('chu vi') && (nameLow.includes('archimedes') || nameLow.includes('bán kính') || nameLow.includes('hình tròn'))) ||
      (lesson.id === 'g5-geo-circle' && hay.includes('2\\pi r')))
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'circle_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'r', label: 'Bán kính R', min: 1.0, max: 2.5, step: 0.1, defaultValue: 2.0 },
        { key: 'n', label: 'Số cạnh đa giác kẹp n', min: 4, max: 36, step: 2, defaultValue: 8 },
        { key: 'mode', label: 'Chế độ', min: 0, max: 0, step: 1, defaultValue: 0 },
      ],
      preset: { r: 2.0, n: 8, mode: 0 },
      sandboxHint: 'Tăng số cạnh n để thấy đa giác nội/ngoại tiếp ép sát chu vi C = 2πR.',
    };
  }
  if (nameLow.includes('chữ l') || nameLow.includes('đẩy cạnh lõm')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'rect_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Chiều ngang A', min: 3, max: 7, step: 0.5, defaultValue: 5.5 },
        { key: 'b', label: 'Chiều cao B', min: 2.5, max: 5, step: 0.5, defaultValue: 4 },
        { key: 'unfold', label: 'Đẩy cạnh lõm ra ngoài', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
        { key: 'mode', label: 'Chế độ', min: 2, max: 2, step: 1, defaultValue: 2 },
      ],
      preset: { a: 5.5, b: 4, unfold: 65, mode: 2 },
      sandboxHint: 'Kéo thanh Đẩy cạnh lên 100% để chứng minh chu vi hình chữ L đúng bằng 2(A + B).',
    };
  }
  if (nameLow.includes('đẳng chu') && (nameLow.includes('hcn') || nameLow.includes('chữ nhật') || hay.includes('p^2}{16}'))) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'rect_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Chiều dài a (P=20)', min: 1, max: 9, step: 0.5, defaultValue: 5 },
        { key: 'mode', label: 'Chế độ', min: 3, max: 3, step: 1, defaultValue: 3 },
      ],
      preset: { a: 5, mode: 3 },
      sandboxHint: 'Cố định chu vi P = 20: kéo a để thấy diện tích S đạt cực đại 25 tại hình vuông a = b = 5!',
    };
  }
  if (
    nameLow.includes('đường chéo') &&
    (nameLow.includes('hình chữ nhật') || nameLow.includes('hình vuông')) &&
    !nameLow.includes('không gian') &&
    !nameLow.includes('hình hộp') &&
    !nameLow.includes('lập phương')
  ) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'rect_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Chiều dài a', min: 2, max: 7, step: 0.5, defaultValue: 4 },
        { key: 'b', label: 'Chiều rộng b', min: 2, max: 5, step: 0.5, defaultValue: 3 },
        { key: 'mode', label: 'Chế độ', min: 1, max: 1, step: 1, defaultValue: 1 },
      ],
      preset: { a: 4, b: 3, mode: 1 },
      sandboxHint: 'Đường chéo chia HCN thành 2 tam giác vuông → chứng minh d = √(a² + b²).',
    };
  }
  if (
    (nameLow.includes('chu vi') && (nameLow.includes('chữ nhật') || nameLow.includes('hình vuông') || nameLow.includes('nửa chu vi'))) &&
    !nameLow.includes('tam giác')
  ) {
    const isSq = nameLow.includes('hình vuông') && !nameLow.includes('chữ nhật');
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'rect_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: isSq ? 'Cạnh hình vuông a' : 'Chiều dài a', min: 2, max: 7, step: 0.5, defaultValue: isSq ? 4 : 5 },
        { key: 'b', label: isSq ? 'Cạnh b' : 'Chiều rộng b', min: 2, max: 5, step: 0.5, defaultValue: isSq ? 4 : 3 },
        { key: 'unfold', label: 'Trải thẳng 4 cạnh', min: 0, max: 100, step: 5, defaultValue: 85, unit: '%' },
        { key: 'mode', label: 'Chế độ', min: 0, max: 0, step: 1, defaultValue: 0 },
      ],
      preset: { a: isSq ? 4 : 5, b: isSq ? 4 : 3, unfold: 85, mode: 0 },
      sandboxHint: 'Trải thẳng 4 cạnh thành một đoạn dây duy nhất để thấy rõ P = 2(a + b).',
    };
  }
  if (
    !lesson.id.includes('complex-barycentric') &&
    (nameLow.includes('s = p') ||
      nameLow.includes('diện tích theo r (nội tiếp)') ||
      nameLow.includes('khoảng cách đỉnh tới tiếp điểm nội tiếp') ||
      nameLow.includes('tâm nội tiếp i'))
  ) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'triangle_variants_lab',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Cạnh a', min: 3, max: 7, step: 0.5, defaultValue: 5 },
        { key: 'b', label: 'Cạnh b', min: 3, max: 7, step: 0.5, defaultValue: 4 },
        { key: 'c', label: 'Cạnh c', min: 3, max: 7, step: 0.5, defaultValue: 6 },
        { key: 'mode', label: 'Chế độ', min: 1, max: 1, step: 1, defaultValue: 1 },
      ],
      preset: { a: 5, b: 4, c: 6, mode: 1 },
      sandboxHint: 'Chia tam giác thành 3 tam giác con chung đỉnh I có cùng đường cao r → S = p·r.',
    };
  }
  if (nameLow.includes('tam giác đều') && lesson.sandboxKind !== 'solid_3d' && !nameLow.includes('chóp')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'triangle_variants_lab',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Cạnh tam giác đều a', min: 2, max: 7, step: 0.5, defaultValue: 5 },
        { key: 'mode', label: 'Chế độ', min: 2, max: 2, step: 1, defaultValue: 2 },
      ],
      preset: { a: 5, mode: 2 },
      sandboxHint: 'Đường cao chia tam giác đều thành 2 tam giác vuông → h = a√3/2, S = a²√3/4.',
    };
  }
  if (nameLow.includes('định lý sin') || hay.includes('abc}{4r}')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'triangle_variants_lab',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Cạnh a', min: 3, max: 7, step: 0.5, defaultValue: 5 },
        { key: 'b', label: 'Cạnh b', min: 3, max: 7, step: 0.5, defaultValue: 4.5 },
        { key: 'c', label: 'Cạnh c', min: 3, max: 7, step: 0.5, defaultValue: 6 },
        { key: 'mode', label: 'Chế độ', min: 3, max: 3, step: 1, defaultValue: 3 },
      ],
      preset: { a: 5, b: 4.5, c: 6, mode: 3 },
      sandboxHint: 'Đường tròn ngoại tiếp (O, R) minh họa a/sin A = 2R và S = abc/(4R).',
    };
  }
  if (nameLow.includes('chu vi') && nameLow.includes('tam giác')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'triangle_variants_lab',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Cạnh a', min: 2.5, max: 7, step: 0.5, defaultValue: 5 },
        { key: 'b', label: 'Cạnh b', min: 2.5, max: 7, step: 0.5, defaultValue: 4 },
        { key: 'c', label: 'Cạnh c', min: 2.5, max: 7, step: 0.5, defaultValue: 6 },
        { key: 'mode', label: 'Chế độ', min: 0, max: 0, step: 1, defaultValue: 0 },
      ],
      preset: { a: 5, b: 4, c: 6, mode: 0 },
      sandboxHint: 'Trải thẳng 3 cạnh tam giác thành 1 đoạn dây dài P = a + b + c.',
    };
  }

  // =========================================================================
  // SECTION B: INTERNATIONAL OLYMPIAD (IMO) BESPOKE 2D/3D PROOF ENGINES
  // =========================================================================
  if (
    lesson.branch === 'geometry' &&
    (nameLow.includes('nghịch đảo') || nameLow.includes('apollonius') || hay.includes('op^*')) &&
    !nameLow.includes('bán kính') &&
    !nameLow.includes('möbius') &&
    !nameLow.includes('modulo')
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'inversion_3d',
      defaultCamera: 'front',
      params: [
        { key: 'r', label: 'Bán kính R', min: 1.2, max: 2.6, step: 0.1, defaultValue: 2.0 },
        { key: 'dist', label: 'Khoảng cách d(O, Δ)', min: 1.4, max: 3.4, step: 0.2, defaultValue: 2.6 },
        { key: 'deg', label: 'Vị trí điểm P', min: -55, max: 55, step: 5, defaultValue: 25 + (entryIndex % 3) * 10, unit: '°' },
      ],
      preset: { r: 2.0, dist: 2.6, deg: 25 + (entryIndex % 3) * 10 },
      sandboxHint: `Phép nghịch đảo 2D: ${entry.name}. Kéo điểm P để kiểm chứng OP·OP* = R².`,
    };
  }
  if (nameLow.includes('9 điểm') || nameLow.includes('feuerbach') || nameLow.includes('carnot') || nameLow.includes('đối trung') || nameLow.includes('lemoine')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'nine_point_circle_3d',
      defaultCamera: 'front',
      params: [
        { key: 'aDeg', label: 'Vị trí đỉnh A trên (O)', min: 45, max: 155, step: 3, defaultValue: 90 + (entryIndex % 5) * 10, unit: '°' },
      ],
      preset: { aDeg: 90 + (entryIndex % 5) * 10 },
      sandboxHint: `Mô hình 2D Euler & Feuerbach: ${entry.name}.`,
    };
  }
  if (nameLow.includes('đẳng phương') || nameLow.includes('monge') || nameLow.includes('trực giao')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'radical_axis_3d',
      defaultCamera: 'front',
      params: [
        { key: 'r1', label: 'Bán kính R₁', min: 0.7, max: 1.8, step: 0.1, defaultValue: 1.35 },
        { key: 'r2', label: 'Bán kính R₂', min: 0.7, max: 1.8, step: 0.1, defaultValue: 1.15 },
        { key: 'r3', label: 'Bán kính R₃', min: 0.7, max: 1.8, step: 0.1, defaultValue: 1.25 },
      ],
      preset: { r1: 1.35, r2: 1.15, r3: 1.25 },
      sandboxHint: `Tâm đẳng phương & Chùm đường tròn: ${entry.name}.`,
    };
  }
  if (
    (nameLow.includes('simson') || (nameLow.includes('steiner') && !nameLow.includes('tỉ số kép')) || nameLow.includes('miquel') || nameLow.includes('bàn đạp')) &&
    !nameLow.includes('thể tích') &&
    !nameLow.includes('tứ diện') &&
    !nameLow.includes('simson 3d')
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'simson_steiner_3d',
      defaultCamera: 'front',
      params: [
        { key: 'pDeg', label: 'Góc vị trí điểm P', min: -175, max: 175, step: 5, defaultValue: 40 + (entryIndex % 6) * 20, unit: '°' },
      ],
      preset: { pDeg: 40 + (entryIndex % 6) * 20 },
      sandboxHint: `Đường thẳng Simson & Điểm Miquel: ${entry.name}.`,
    };
  }
  if (
    lesson.branch === 'geometry' &&
    (nameLow.includes('điều hòa') || nameLow.includes('đối cực') || nameLow.includes('tỉ số kép') || nameLow.includes('la hire') || nameLow.includes('brokard') || nameLow.includes('pascal') || nameLow.includes('brianchon') || nameLow.includes('desargues'))
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'harmonic_bundle_3d',
      defaultCamera: 'front',
      params: [
        { key: 'dist', label: 'Khoảng cách PO', min: 2.3, max: 4.0, step: 0.1, defaultValue: 3.3 },
        { key: 'secDeg', label: 'Góc cát tuyến PCD', min: -24, max: 24, step: 2, defaultValue: -12 + (entryIndex % 5) * 6, unit: '°' },
      ],
      preset: { dist: 3.3, secDeg: -12 + (entryIndex % 5) * 6 },
      sandboxHint: `Hàng điểm điều hòa & Cực-Đối cực: ${entry.name}.`,
    };
  }
  if (nameLow.includes('engel') || nameLow.includes('titu') || nameLow.includes('cộng mẫu số') || nameLow.includes('cộng nghịch đảo')) {
    return {
      sandboxKind: 'inequality_3d',
      sandboxVariant: 'engel_titu',
      defaultCamera: '3d',
      params: [
        { key: 'x0', label: 'Mẫu số x', min: 0.6, max: 4.2, step: 0.2, defaultValue: 1.4 },
        { key: 'y0', label: 'Mẫu số y', min: 0.6, max: 4.2, step: 0.2, defaultValue: 3.0 },
      ],
      preset: { x0: 1.4, y0: 3.0 },
      sandboxHint: `Mặt cong Engel / Titu 3D: a²/x + b²/y ≥ (a+b)²/(x+y) với mọi x, y > 0.`,
    };
  }
  if (nameLow.includes('schur')) {
    return {
      sandboxKind: 'inequality_3d',
      sandboxVariant: 'schur_3d',
      defaultCamera: '3d',
      params: [
        { key: 'x', label: 'Biến a', min: 0.2, max: 2.4, step: 0.1, defaultValue: 1.8 },
        { key: 'y', label: 'Biến b', min: 0.2, max: 2.4, step: 0.1, defaultValue: 1.2 },
      ],
      preset: { x: 1.8, y: 1.2 },
      sandboxHint: `Mặt cong Schur bậc 3 (c = 1): a³ + b³ + 1 + 3ab ≥ ab(a+b) + b(b+1) + a(a+1).`,
    };
  }
  if (
    nameLow.includes('hölder') ||
    nameLow.includes('holder') ||
    (nameLow.includes('minkowski') && !nameLow.includes('điểm lưới') && !nameLow.includes('lưới')) ||
    nameLow.includes('muirhead') ||
    nameLow.includes('karamata') ||
    nameLow.includes('s.o.s') ||
    nameLow.includes('u.v.w') ||
    nameLow.includes('vasc')
  ) {
    return {
      sandboxKind: 'inequality_3d',
      sandboxVariant: 'holder_muirhead_3d',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Biến a', min: 0.4, max: 2.5, step: 0.1, defaultValue: 1.8 },
        { key: 'b', label: 'Biến b', min: 0.4, max: 2.5, step: 0.1, defaultValue: 1.1 },
      ],
      preset: { a: 1.8, b: 1.1 },
      sandboxHint: `Mặt cong bất đẳng thức Olympic 3D: ${entry.name}.`,
    };
  }
  if (
    nameLow.includes('căn đơn vị') ||
    nameLow.includes('chia đường tròn') ||
    nameLow.includes('đa thức chebyshev') ||
    nameLow.includes('eisenstein') ||
    nameLow.includes('gauss-lucas')
  ) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'roots_of_unity_3d',
      defaultCamera: 'front',
      params: [
        { key: 'n', label: 'Bậc căn đơn vị n', min: 3, max: 12, step: 1, defaultValue: 5 + (entryIndex % 5) },
      ],
      preset: { n: 5 + (entryIndex % 5) },
      sandboxHint: `Đa thức & Căn đơn vị: ${entry.name}.`,
    };
  }
  if (
    nameLow.includes('pell') ||
    nameLow.includes('bước nhảy viète') ||
    nameLow.includes('xuống thang') ||
    (nameLow.includes('brahmagupta') && !nameLow.includes('tứ giác'))
  ) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'pell_hyperbola_3d',
      defaultCamera: 'front',
      params: [
        { key: 'D', label: 'Hệ số D', min: 2, max: 7, step: 1, defaultValue: [2, 3, 5, 6, 7][entryIndex % 5] },
      ],
      preset: { D: [2, 3, 5, 6, 7][entryIndex % 5] },
      sandboxHint: `Hyperbol nghiệm nguyên Pell: ${entry.name}.`,
    };
  }
  if (
    nameLow.includes('ramsey') ||
    nameLow.includes('turán') ||
    nameLow.includes('mantel') ||
    nameLow.includes('hall') ||
    nameLow.includes('dirac') ||
    (nameLow.includes('cayley') && !nameLow.includes('hamilton')) ||
    nameLow.includes('könig')
  ) {
    return {
      sandboxKind: 'number_theory_3d',
      sandboxVariant: 'ramsey_turan_3d',
      defaultCamera: 'front',
      params: [
        { key: 'pattern', label: 'Kiểu tô màu K₆', min: 0, max: 5, step: 1, defaultValue: entryIndex % 6 },
      ],
      preset: { pattern: entryIndex % 6 },
      sandboxHint: `Đồ thị Olympic Ramsey & Turán: ${entry.name}.`,
    };
  }
  if (
    (nameLow.includes('catalan') && !nameLow.includes('mihăilescu') && !nameLow.includes('mihailescu')) ||
    nameLow.includes('burnside') ||
    nameLow.includes('stirling') ||
    nameLow.includes('phân hoạch') ||
    nameLow.includes('sperner') ||
    nameLow.includes('dilworth')
  ) {
    return {
      sandboxKind: 'number_theory_3d',
      sandboxVariant: 'catalan_dyck_3d',
      defaultCamera: 'front',
      params: [
        { key: 'n', label: 'Bậc lưới Catalan n', min: 2, max: 5, step: 1, defaultValue: 3 + (entryIndex % 3) },
      ],
      preset: { n: 3 + (entryIndex % 3) },
      sandboxHint: `Lưới đường đi Dyck & Tổ hợp Olympic: ${entry.name}.`,
    };
  }
  if (nameLow.includes('lte') || nameLow.includes('trung hoa') || nameLow.includes('legendre') || nameLow.includes('wilson') || nameLow.includes('lucas') || nameLow.includes('möbius') || nameLow.includes('thuận nghịch') || nameLow.includes('zsigmondy')) {
    return {
      sandboxKind: 'number_theory_3d',
      sandboxVariant: 'crt_qr_3d',
      defaultCamera: '3d',
      params: [
        { key: 'm', label: 'Modulo m', min: 3, max: 7, step: 1, defaultValue: 5 },
        { key: 'n', label: 'Modulo n', min: 3, max: 7, step: 1, defaultValue: 4 },
        { key: 'x', label: 'Số nguyên x', min: 0, max: 35, step: 1, defaultValue: 7 + (entryIndex % 11) },
      ],
      preset: { m: 5, n: 4, x: 7 + (entryIndex % 11) },
      sandboxHint: `Lưới đồng dư Số học Olympic 3D: ${entry.name}.`,
    };
  }

  // =========================================================================
  // SECTION C: CALCULUS (Checked BEFORE Trig Identities so (tan x)' / ∫ cos x match here!)
  // =========================================================================
  if (lesson.branch === 'algebra' && (hay.includes('maclaurin') || hay.includes('taylor') || lesson.id === 'stem-calc-taylor-maclaurin')) {
    if (texCompact.includes('e^x')) {
      return makeIdentityLabSim(15, 0.7, 'Khai triển Maclaurin 3D của eˣ: đa thức bậc 3 ôm sát đường cong quanh x = 0.', -2.0, 1.3);
    }
    if (texCompact.includes('\\cosx') || nameLow.includes('cos x') || nameLow.includes('cos(x)')) {
      return makeIdentityLabSim(16, 0.9, 'Khai triển Maclaurin 3D của cos(x) ≈ 1 - x²/2 + x⁴/24.', -2.2, 2.2);
    }
    if (texCompact.includes('\\ln(1+x)') || nameLow.includes('ln(1 + x)') || nameLow.includes('ln(1+x)')) {
      return makeIdentityLabSim(17, 0.5, 'Khai triển Maclaurin 3D của ln(1+x) ≈ x - x²/2 + x³/3.', -0.65, 1.15);
    }
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'taylor_approx_3d',
      defaultCamera: 'front',
      params: [
        { key: 'deg', label: 'Bậc đa thức n', min: 1, max: 7, step: 2, defaultValue: 5 },
      ],
      preset: { deg: 5 },
      sandboxHint: 'Tăng bậc đa thức Taylor để thấy đường xấp xỉ ôm sát sin(x) rộng hơn.',
    };
  }
  if (
    !nameLow.includes('abel') &&
    (hay.includes('tích phân từng phần') || hay.includes('\\int u\\,dv') || hay.includes('uv - \\int'))
  ) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'ibp_area_proof',
      defaultCamera: 'front',
      params: [
        { key: 'uMax', label: 'Cận u', min: 1.5, max: 3.4, step: 0.2, defaultValue: 2.8 },
        { key: 'pow', label: 'Bậc đường cong p', min: 1.2, max: 3.0, step: 0.2, defaultValue: 1.8 },
      ],
      preset: { uMax: 2.8, pow: 1.8 },
      sandboxHint: 'Chứng minh tích phân từng phần bằng tổng 2 vùng diện tích ghép khít thành hình chữ nhật u·v.',
    };
  }
  if (
    hay.includes('rolle') ||
    hay.includes('giá trị trung bình') ||
    (hay.includes('lagrange') && (isCalcLesson || nameLow.includes('mvt') || nameLow.includes('trung bình')))
  ) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'lagrange_mvt_3d',
      defaultCamera: 'front',
      params: [
        { key: 'x1', label: 'Đầu mút a', min: -2.4, max: -0.4, step: 0.2, defaultValue: -1.6 },
        { key: 'x2', label: 'Đầu mút b', min: 0.6, max: 2.6, step: 0.2, defaultValue: 1.8 },
        { key: 'a', label: 'Hệ số cong a', min: 0.2, max: 0.8, step: 0.1, defaultValue: 0.4 },
      ],
      preset: { x1: -1.6, x2: 1.8, a: 0.4 },
      sandboxHint: 'Tiếp tuyến tại điểm c luôn song song với dây cung nối A(a, f(a)) và B(b, f(b)).',
    };
  }
  if (hay.includes('tròn xoay') || hay.includes('v = \\pi \\int') || hay.includes('v_x = \\pi \\int')) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'solid_revolution',
      defaultCamera: '3d',
      params: [
        { key: 'k', label: 'Độ cong k', min: 0.1, max: 0.6, step: 0.05, defaultValue: 0.35 },
        { key: 'b', label: 'Bán kính gốc b', min: 0.2, max: 1.2, step: 0.1, defaultValue: 0.6 },
        { key: 'x2', label: 'Cận trên x₂', min: 1.2, max: 3.2, step: 0.2, defaultValue: 2.4 },
      ],
      preset: { k: 0.35, b: 0.6, x2: 2.4 },
      sandboxHint: 'Quay đường cong f(x) quanh trục Ox tạo vật thể tròn xoay 3D có thể tích V = π∫[f(x)]²dx.',
    };
  }
  // Hyperbolic identities & derivatives (guard before generic integral/log rules!)
  if (texCompact.includes('\\cosh^2') && texCompact.includes('\\sinh^2')) {
    return makeIdentityLabSim(122, 0.8, 'Đẳng thức Hyperbolic cơ bản: cosh²(x) - sinh²(x) ≡ 1 trên toàn ℝ.', -2.0, 2.0);
  }
  // Tangent-line inequalities e^x >= x + 1 and ln(x) <= x - 1
  if (texCompact.includes('e^x\\gex+1') || nameLow.includes('tiếp tuyến hàm mũ')) {
    return makeIdentityLabSim(121, 0.0, 'BĐT tiếp tuyến eˣ ≥ x + 1: đường thẳng y = x + 1 tiếp xúc eˣ tại đúng x = 0.', -1.8, 1.2);
  }
  if (texCompact.includes('\\lnx\\lex-1') || nameLow.includes('tiếp tuyến logarit')) {
    return makeIdentityLabSim(120, 1.0, 'BĐT tiếp tuyến ln(x) ≤ x - 1: tiếp xúc tại đúng x = 1 với mọi x > 0.', 0.2, 3.0);
  }

  // Integrals & Antiderivatives (exact function matching; NEVER hijack inequalities, hyperbolic, diff-eq, or double integrals!)
  if (
    lesson.sandboxKind !== 'inequality_3d' &&
    !nameLow.includes('hermite') &&
    !nameLow.includes('cauchy-schwarz') &&
    !nameLow.includes('hyperbolic') &&
    !nameLow.includes('vi phân') &&
    !nameLow.includes('fubini') &&
    !texLow.includes('\\iint') &&
    (hay.includes('\\int') || nameLow.includes('nguyên hàm') || nameLow.includes('tích phân'))
  ) {
    if (nameLow.includes('hằng số') || texCompact.includes('\\intk\\,dx') || texCompact.includes('\\int0\\,dx')) {
      return makeIntegralLabSim(66, 2.0, 0.3, 2.5, 'Trực quan 2D: ∫ k dx = k·x + C (diện tích hình chữ nhật chiều cao k).');
    }
    if (nameLow.includes('1/sin x') || texCompact.includes('\\frac{dx}{\\sinx}')) {
      return makeIntegralLabSim(67, 2.0, 0.7, 2.5, 'Trực quan 2D: ∫ dx/sin(x) = ln|tan(x/2)| + C.');
    }
    if (nameLow.includes('1/cos x') || texCompact.includes('\\frac{dx}{\\cosx}')) {
      return makeIntegralLabSim(68, 0.8, -0.6, 1.1, 'Trực quan 2D: ∫ dx/cos(x) = ln|tan(x/2 + π/4)| + C.');
    }
    if (hay.includes('e^{-x^2}') || nameLow.includes('tích phân chuẩn hóa gauss') || nameLow.includes('tích phân gauss')) {
      return makeIntegralLabSim(63, 2.0, 0.3, 2.8, 'Tích phân Gauss ∫₀ᵇ e^(-x²) dx hội tụ nhanh về √π/2 ≈ 0.8862!');
    }
    if (hay.includes('\\frac{dx}{x^2}') || nameLow.includes('1/x^2')) {
      return makeIntegralLabSim(38, 2.4, 0.9, 3.3, 'Trực quan 2D: ∫ (1/x²) dx = -1/x + C.');
    }
    if (hay.includes('\\frac{dx}{x}') || hay.includes('\\frac{1}{x}') || nameLow.includes('1/x') || nameLow.includes('1/(ax+b)')) {
      return makeIntegralLabSim(31, 2.4, 0.8, 3.3, 'Trực quan 2D: diện tích dưới 1/x bằng đúng độ tăng hàm nguyên hàm ln|x|.');
    }
    if (nameLow.includes('nguyên hàm a^x') || hay.includes('\\int a^x')) {
      return makeIntegralLabSim(62, 1.5, -0.4, 2.0, 'Trực quan 2D: ∫ aˣ dx = aˣ / ln(a) + C (minh họa với a = 2).');
    }
    if (nameLow.includes('nguyên hàm e^x') || hay.includes('\\int e^x') || hay.includes('1 + e^x')) {
      return makeIntegralLabSim(32, 1.3, -0.6, 1.7, 'Trực quan 2D: nguyên hàm của hàm mũ eˣ chính là eˣ.');
    }
    if (hay.includes('\\cos^2') || nameLow.includes('1/cos^2')) {
      return makeIntegralLabSim(37, 0.9, 0.2, 1.1, 'Trực quan 2D: ∫ dx/cos²(x) = tan(x) + C.');
    }
    if (hay.includes('\\sin^2') && (hay.includes('\\frac{dx}') || nameLow.includes('1/sin^2'))) {
      return makeIntegralLabSim(39, 2.1, 0.7, 2.5, 'Trực quan 2D: ∫ dx/sin²(x) = -cot(x) + C.');
    }
    if (nameLow.includes('nguyên hàm tan') || hay.includes('\\int \\tan')) {
      return makeIntegralLabSim(60, 1.0, 0.2, 1.15, 'Trực quan 2D: ∫ tan(x) dx = -ln|cos(x)| + C.');
    }
    if (nameLow.includes('nguyên hàm cot') || hay.includes('\\int \\cot')) {
      return makeIntegralLabSim(61, 2.0, 0.6, 2.5, 'Trực quan 2D: ∫ cot(x) dx = ln|sin(x)| + C.');
    }
    if (hay.includes('x^2 - a^2') || hay.includes('x^2 - 1')) {
      return makeIntegralLabSim(64, 2.6, 1.6, 3.4, 'Trực quan 2D: ∫ dx/(x²-1) = ½ ln|(x-1)/(x+1)| + C.');
    }
    if (hay.includes('\\arctan') || hay.includes('x^2 + 1') || hay.includes('x^2 + a^2')) {
      return makeIntegralLabSim(35, 2.0, 0.3, 2.9, 'Trực quan 2D: ∫ dx/(x²+1) = arctan(x) + C.');
    }
    if (hay.includes('\\int \\sqrt{a^2 - x^2}') || nameLow.includes('nguyên hàm √(a^2 - x^2)')) {
      return makeIntegralLabSim(65, 1.6, 0.3, 1.95, 'Trực quan 2D: ∫ √(a²-x²) dx tính diện tích dưới cung tròn bán kính a.');
    }
    if (hay.includes('\\arcsin') || hay.includes('\\sqrt{1-x^2}') || hay.includes('\\sqrt{a^2-x^2}')) {
      return makeIntegralLabSim(36, 0.75, 0.2, 0.9, 'Trực quan 2D: ∫ dx/√(1-x²) = arcsin(x) + C.');
    }
    if (nameLow.includes('nguyên hàm cos') || hay.includes('\\int \\cos')) {
      return makeIntegralLabSim(34, 2.2, 0.4, 3.1, 'Trực quan 2D: ∫ cos(x) dx = sin(x) + C.');
    }
    if (nameLow.includes('nguyên hàm sin') || hay.includes('\\int \\sin') || nameLow.includes('wallis')) {
      return makeIntegralLabSim(33, 2.2, 0.4, 3.1, 'Trực quan 2D: ∫ sin(x) dx = -cos(x) + C.');
    }
    if (
      texCompact.includes('x^n') ||
      texCompact.includes('x^{\\alpha}') ||
      texCompact.includes('x^2') ||
      nameLow.includes('lũy thừa') ||
      nameLow.includes('riemann')
    ) {
      return makeIntegralLabSim(30, 1.8, 0.4, 2.4, 'Trực quan 2D: tổng Riemann dưới f(x) = x² bằng đúng x³/3.');
    }
  }

  // Derivatives (strictly exclude geometry transformations, integrals, hyperbolic, and "không cần đạo hàm"!)
  if (
    lesson.branch === 'algebra' &&
    !nameLow.includes('phép quay') &&
    !nameLow.includes('tịnh tiến') &&
    !nameLow.includes('không cần đạo hàm') &&
    !nameLow.includes('hyperbolic') &&
    !texLow.includes('\\int') &&
    (nameLow.includes('đạo hàm') ||
      texLow.includes(")'") ||
      texLow.includes("f'(x)") ||
      (isCalcLesson && texLow.includes("y'")))
  ) {
    if (nameLow.includes('định nghĩa đạo hàm') || texLow.includes('\\Delta x \\to 0')) {
      return {
        sandboxKind: 'function_3d',
        sandboxVariant: 'secant_tangent',
        defaultCamera: 'front',
        params: [
          { key: 'a', label: 'Độ cong a', min: 0.2, max: 1.5, step: 0.1, defaultValue: 0.5 },
          { key: 'x0', label: 'Điểm x₀', min: -2, max: 2.5, step: 0.25, defaultValue: 1.25 },
          { key: 'dx', label: 'Số gia Δx', min: 0.05, max: 2.0, step: 0.05, defaultValue: 0.9 },
        ],
        preset: { a: 0.5, x0: 1.25, dx: 0.9 },
        sandboxHint: 'Kéo Δx tiến dần về 0.05 để thấy cát tuyến MN tiến tới đúng tiếp tuyến f\'(x₀).',
      };
    }
    if (nameLow.includes('hằng số') || hay.includes('(c)\' = 0')) {
      return makeDerivLabSim(55, 0.8, -2.5, 2.5, 'Đạo hàm hằng số (C)\' = 0: đồ thị nằm ngang có tiếp tuyến độ dốc 0.');
    }
    if (nameLow.includes('logarit tự nhiên') || hay.includes('(\\ln')) {
      return makeDerivLabSim(27, 1.0, 0.25, 3.4, 'Đạo hàm (ln x)\' = 1/x cùng tiếp tuyến trực quan tại x₀.');
    }
    if (nameLow.includes('logarit cơ số') || hay.includes('(\\log_a')) {
      return makeDerivLabSim(51, 1.2, 0.3, 3.4, 'Đạo hàm (log₂ x)\' = 1/(x·ln 2) cùng tiếp tuyến tại x₀.');
    }
    if (nameLow.includes('hàm mũ a^x') || hay.includes('(a^x)\'')) {
      return makeDerivLabSim(50, 0.8, -2.0, 1.8, 'Đạo hàm (aˣ)\' = aˣ·ln(a) (minh họa với a = 2).');
    }
    if (hay.includes('e^x') || hay.includes('e^{') || nameLow.includes('malthus')) {
      return makeDerivLabSim(26, 0.5, -2.0, 1.3, 'Đạo hàm (eˣ)\' = eˣ: đường hàm số và đạo hàm trùng khít nhau.');
    }
    if (hay.includes('\\sqrt{x}')) {
      return makeDerivLabSim(21, 1.2, 0.2, 3.4, 'Đạo hàm (√x)\' = 1/(2√x) cùng tiếp tuyến tại x₀.');
    }
    if (hay.includes('(\\frac{1}{x})') || nameLow.includes('1/x')) {
      return makeDerivLabSim(22, 1.1, 0.45, 3.4, 'Đạo hàm (1/x)\' = -1/x²: tiếp tuyến luôn có hệ số góc âm.');
    }
    if (nameLow.includes('arccos') || hay.includes('\\arccos')) {
      return makeDerivLabSim(53, 0.4, -0.85, 0.85, 'Đạo hàm (arccos x)\' = -1/√(1-x²) trong miền (-1, 1).');
    }
    if (nameLow.includes('arcsin') || hay.includes('\\arcsin')) {
      return makeDerivLabSim(29, 0.4, -0.85, 0.85, 'Đạo hàm (arcsin x)\' = 1/√(1-x²) trong miền (-1, 1).');
    }
    if (nameLow.includes('arccot') || hay.includes('arccot')) {
      return makeDerivLabSim(54, 0.8, -2.8, 2.8, 'Đạo hàm (arccot x)\' = -1/(1+x²) luôn âm trên ℝ.');
    }
    if (nameLow.includes('arctan') || hay.includes('\\arctan')) {
      return makeDerivLabSim(28, 0.8, -3.0, 3.0, 'Đạo hàm (arctan x)\' = 1/(1+x²) có dạng chuông đối xứng.');
    }
    if (nameLow.includes('hàm cot') || hay.includes('(\\cot')) {
      return makeDerivLabSim(52, 1.2, 0.5, 2.6, 'Đạo hàm (cot x)\' = -1/sin²(x) luôn âm trên mỗi khoảng xác định.');
    }
    if (nameLow.includes('hàm tan') || hay.includes('(\\tan')) {
      return makeDerivLabSim(25, 0.5, -1.1, 1.1, 'Đạo hàm (tan x)\' = 1/cos²(x) luôn dương.');
    }
    if (nameLow.includes('hàm cos') || hay.includes('(\\cos')) {
      return makeDerivLabSim(24, 0.8, -3.1, 3.1, 'Đạo hàm (cos x)\' = -sin(x) cùng tiếp tuyến trực quan.');
    }
    if (nameLow.includes('hàm sin') || hay.includes('(\\sin')) {
      return makeDerivLabSim(23, 0.8, -3.1, 3.1, 'Đạo hàm (sin x)\' = cos(x): độ dốc tiếp tuyến sin(x) đúng bằng tung độ cos(x).');
    }
    return makeDerivLabSim(20, 1.0, -1.9, 1.9, 'Đạo hàm lũy thừa (x³)\' = 3x² cùng tiếp tuyến di động.');
  }

  // =========================================================================
  // SECTION D: TRIGONOMETRY (Careful precedence: Sum/Diff -> Power Reduce -> Double/Triple -> Prod/Sum)
  // =========================================================================
  if (nameLow.includes('góc đặc biệt') && (nameLow.includes('30') || nameLow.includes('45') || nameLow.includes('60'))) {
    return {
      sandboxKind: 'pythagoras_3d',
      sandboxVariant: 'trig_right',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Cạnh kề a', min: 1.5, max: 6, step: 0.5, defaultValue: 3.5 },
        { key: 'b', label: 'Cạnh đối b', min: 1.5, max: 6, step: 0.5, defaultValue: 3.5 },
      ],
      preset: { a: 3.5, b: 3.5 },
      sandboxHint: 'Tam giác vuông kiểm chứng tỉ số lượng giác các góc đặc biệt 30°, 45°, 60°.',
    };
  }
  if (nameLow.includes('dấu') && nameLow.includes('góc phần tư')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_unit',
      defaultCamera: 'front',
      params: [
        { key: 'alphaDeg', label: 'Góc quay α (4 góc phần tư)', min: 0, max: 360, step: 15, defaultValue: 135, unit: '°' },
      ],
      preset: { alphaDeg: 135 },
      sandboxHint: 'Quay góc α qua 4 góc phần tư I, II, III, IV để quan sát trực tiếp dấu của cos α (hoành độ) và sin α (tung độ).',
    };
  }
  // Addition formulas MUST come before Product-to-Sum!
  if (nameLow.includes('góc lệch π/4') || texCompact.includes('\\tan(\\frac{\\pi}{4}') || texCompact.includes('\\tan\\left(\\frac{\\pi}{4}')) {
    return makeIdentityLabSim(127, 0.2, 'Công thức góc lệch π/4: tan(π/4 + x) ≡ (1 + tan x)/(1 - tan x).', -0.9, 0.48);
  }
  if (
    nameLow === 'tan tổng' ||
    nameLow === 'tan hiệu' ||
    nameLow === 'cot tổng' ||
    nameLow === 'cot hiệu' ||
    nameLow.includes('công thức cộng tan')
  ) {
    return makeIdentityLabSim(126, 0.3, 'Công thức cộng tan(a + b) ≡ (tan a + tan b)/(1 - tan a·tan b) với b = 0.4.', -0.9, 0.8);
  }
  if (
    !nameLow.includes('thể tích') &&
    !nameLow.includes('tứ diện') &&
    !nameLow.includes('phân giác') &&
    (nameLow.includes('công thức cộng') ||
      nameLow === 'cos tổng' ||
      nameLow === 'cos hiệu' ||
      nameLow === 'sin tổng' ||
      nameLow === 'sin hiệu')
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_sum_proof',
      defaultCamera: 'top',
      params: [
        { key: 'alphaDeg', label: 'Góc a', min: 15, max: 60, step: 5, defaultValue: 35, unit: '°' },
        { key: 'betaDeg', label: 'Góc b', min: 10, max: 50, step: 5, defaultValue: 25, unit: '°' },
      ],
      preset: { alphaDeg: 35, betaDeg: 25 },
      sandboxHint: 'Hai tam giác vuông ghép chồng cạnh huyền đơn vị chứng minh trực tiếp công thức cộng sin(a+b) & cos(a+b).',
    };
  }
  // Power reduction & Half-angle MUST come before Double/Triple angle!
  if (nameLow.includes('hạ bậc tan') || texCompact.includes('\\tan^2a=\\frac{1-\\cos2a}')) {
    return makeIdentityLabSim(117, 0.4, 'Hạ bậc tan²(x) ≡ (1 - cos 2x)/(1 + cos 2x).', -1.0, 1.0);
  }
  if (nameLow.includes('chia đôi góc sin') || texCompact.includes('\\sin^2\\frac{a}{2}')) {
    return makeIdentityLabSim(123, 1.1, 'Công thức chia đôi góc: sin²(x/2) ≡ (1 - cos x)/2.');
  }
  if (nameLow.includes('chia đôi góc cos') || texCompact.includes('\\cos^2\\frac{a}{2}')) {
    return makeIdentityLabSim(124, 1.1, 'Công thức chia đôi góc: cos²(x/2) ≡ (1 + cos x)/2.');
  }
  if (nameLow.includes('chia đôi góc tan') || texCompact.includes('\\tan\\frac{a}{2}=\\frac{1-\\cos')) {
    return makeIdentityLabSim(125, 0.9, 'Công thức chia đôi góc: tan(x/2) ≡ (1 - cos x)/sin(x).', -2.0, 2.0);
  }
  if (hay.includes('\\sin^6') || hay.includes('sin⁶')) {
    return makeIdentityLabSim(6, 0.7, 'Kiểm chứng 3D: sin⁶(x) + cos⁶(x) ≡ (5 + 3cos 4x)/8.');
  }
  if (hay.includes('\\sin^4') || hay.includes('sin⁴')) {
    return makeIdentityLabSim(5, 0.7, 'Kiểm chứng 3D: sin⁴(x) + cos⁴(x) ≡ (3 + cos 4x)/4.');
  }
  if (nameLow.includes('hạ bậc') && nameLow.includes('sin') && (hay.includes('\\sin^3') || nameLow.includes('lập phương'))) {
    return makeIdentityLabSim(3, 0.8, 'Hạ bậc ba sin³(x) ≡ (3sin x - sin 3x)/4 trong không gian 3D.');
  }
  if (nameLow.includes('hạ bậc') && nameLow.includes('cos') && (hay.includes('\\cos^3') || nameLow.includes('lập phương'))) {
    return makeIdentityLabSim(4, 0.8, 'Hạ bậc ba cos³(x) ≡ (3cos x + cos 3x)/4 trong không gian 3D.');
  }
  if (nameLow.includes('hạ bậc') && nameLow.includes('cos')) {
    return makeIdentityLabSim(12, 0.7, 'Công thức hạ bậc cos²(x) ≡ (1 + cos 2x)/2.');
  }
  if (nameLow.includes('hạ bậc') && nameLow.includes('sin')) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'trig_double_wave',
      defaultCamera: '3d',
      params: [
        { key: 'mergePct', label: 'Chồng khít 2 sóng', min: 0, max: 100, step: 5, defaultValue: 60, unit: '%' },
        { key: 'waveMode', label: 'Chế độ sóng', min: 0, max: 1, step: 1, defaultValue: 0 },
      ],
      preset: { mergePct: 60, waveMode: 0 },
      sandboxHint: 'Sóng 3D chứng minh sin²(x) ≡ (1 - cos 2x)/2.',
    };
  }
  if (hay.includes('\\sin 3') && !hay.includes('\\sin 30')) {
    return makeIdentityLabSim(1, 0.6, 'So sánh sóng 3D: sin(3x) trùng khít 3sin(x) - 4sin³(x) khi kéo Chồng khít 100%.');
  }
  if (hay.includes('\\cos 3') && !hay.includes('\\cos 30')) {
    return makeIdentityLabSim(2, 0.6, 'So sánh sóng 3D: cos(3x) trùng khít 4cos³(x) - 3cos(x).');
  }
  if (hay.includes('\\sin^3') || hay.includes('sin³')) {
    return makeIdentityLabSim(3, 0.8, 'Hạ bậc ba sin³(x) ≡ (3sin x - sin 3x)/4 trong không gian 3D.');
  }
  if (hay.includes('\\cos^3') || hay.includes('cos³')) {
    return makeIdentityLabSim(4, 0.8, 'Hạ bậc ba cos³(x) ≡ (3cos x + cos 3x)/4 trong không gian 3D.');
  }
  if (nameLow.includes('tích sin·sin') || hay.includes('\\sin a\\sin b = \\frac{1}{2}')) {
    return makeIdentityLabSim(18, 0.9, 'Tích thành tổng: sin(x)·sin(0.7) ≡ ½[cos(x-0.7) - cos(x+0.7)].');
  }
  if (nameLow.includes('tích sin·cos') || hay.includes('\\sin a\\cos b = \\frac{1}{2}')) {
    return makeIdentityLabSim(19, 0.9, 'Tích thành tổng: sin(x)·cos(0.7) ≡ ½[sin(x-0.7) + sin(x+0.7)].');
  }
  if (nameLow.includes('tích thành tổng') || nameLow.includes('tích cos·cos') || hay.includes('\\cos a\\cos b = \\frac{1}{2}')) {
    return makeIdentityLabSim(7, 0.9, 'Tích thành tổng: cos(x)·cos(0.7) ≡ ½[cos(x-0.7) + cos(x+0.7)].');
  }
  if (nameLow.includes('nhân ba tan') || texCompact.includes('\\tan3a=')) {
    return makeIdentityLabSim(114, 0.25, 'Công thức nhân ba tan(3x) ≡ (3tan x - tan³ x)/(1 - 3tan² x).', -0.4, 0.4);
  }
  if (nameLow.includes('nhân đôi tan') || texCompact.includes('\\tan2a=')) {
    return makeIdentityLabSim(112, 0.3, 'Công thức nhân đôi tan(2x) ≡ 2tan(x)/(1 - tan²(x)).', -0.58, 0.58);
  }
  if (nameLow.includes('nhân đôi cot') || texCompact.includes('\\cot2a=')) {
    return makeIdentityLabSim(113, 0.65, 'Công thức nhân đôi cot(2x) ≡ (cot²(x) - 1)/(2cot(x)).', 0.32, 1.25);
  }
  if (nameLow.includes('hiệu cos - cos') || texCompact.includes('\\cosa-\\cosb=')) {
    return makeIdentityLabSim(118, 0.9, 'Hiệu thành tích: cos(x) - cos(0.8) ≡ -2sin((x+0.8)/2)sin((x-0.8)/2).');
  }
  if (nameLow === 'tổng tan' || nameLow === 'hiệu tan' || texCompact.includes('\\tana+\\tanb=') || texCompact.includes('\\tana-\\tanb=')) {
    return makeIdentityLabSim(119, 0.45, 'Tổng tan: tan(x) + tan(0.5) ≡ sin(x+0.5)/(cos x·cos 0.5).', -1.0, 1.0);
  }
  if (nameLow.includes('tổng cos + cos') || hay.includes('\\cos a + \\cos b')) {
    return makeIdentityLabSim(102, 0.9, 'Tổng thành tích: cos(x) + cos(0.8) ≡ 2cos((x+0.8)/2)cos((x-0.8)/2).');
  }
  if (nameLow.includes('hiệu sin - sin') || hay.includes('\\sin a - \\sin b')) {
    return makeIdentityLabSim(103, 0.9, 'Hiệu thành tích: sin(x) - sin(0.8) ≡ 2cos((x+0.8)/2)sin((x-0.8)/2).');
  }
  if (nameLow.includes('tổng thành tích') || hay.includes('\\sin a + \\sin b') || hay.includes('\\sin a + \\sin b + \\sin c')) {
    return makeIdentityLabSim(8, 0.9, 'Tổng thành tích: sin(x) + sin(0.8) ≡ 2sin((x+0.8)/2)cos((x-0.8)/2).');
  }
  if (hay.includes('\\sin x + \\cos x') || hay.includes('a\\sin x + b\\cos x') || hay.includes('\\sqrt{2}\\sin')) {
    return makeIdentityLabSim(9, 0.6, 'Tổng hợp dao động: sin(x) + cos(x) ≡ √2·sin(x + π/4).');
  }
  if (hay.includes('1 + \\cot^2')) {
    return makeIdentityLabSim(101, 1.2, 'Hệ thức lượng giác cơ bản: 1 + cot²(x) ≡ 1/sin²(x).', 0.55, 2.55);
  }
  if (hay.includes('1 + \\tan^2')) {
    return makeIdentityLabSim(10, 0.5, 'Hệ thức lượng giác cơ bản: 1 + tan²(x) ≡ 1/cos²(x).', -1.05, 1.05);
  }
  if (hay.includes('1 - 2\\sin^2')) {
    return makeIdentityLabSim(107, 0.7, 'Công thức nhân đôi cos(2x) ≡ 1 - 2sin²(x).');
  }
  if (hay.includes('\\cos^2 a - \\sin^2 a') || hay.includes('\\cos^2 x - \\sin^2 x')) {
    return makeIdentityLabSim(108, 0.7, 'Công thức nhân đôi cos(2x) ≡ cos²(x) - sin²(x).');
  }
  if (hay.includes('\\cos 2') || hay.includes('cos(2')) {
    return makeIdentityLabSim(11, 0.7, 'Công thức nhân đôi cos(2x) ≡ 2cos²(x) - 1.');
  }
  if (hay.includes('\\sin 2') || hay.includes('sin(2')) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'trig_double_wave',
      defaultCamera: '3d',
      params: [
        { key: 'mergePct', label: 'Chồng khít 2 sóng', min: 0, max: 100, step: 5, defaultValue: 60, unit: '%' },
        { key: 'waveMode', label: 'Chế độ sóng', min: 0, max: 1, step: 1, defaultValue: 1 },
      ],
      preset: { mergePct: 60, waveMode: 1 },
      sandboxHint: 'Sóng 3D chứng minh sin(2x) ≡ 2sin(x)cos(x).',
    };
  }
  if (texCompact.includes('\\frac{2t}{1-t^2}') || nameLow.includes('vạn năng tan')) {
    return makeIdentityLabSim(116, 0.6, 'Công thức vạn năng theo t = tan(x/2): tan(x) ≡ 2t/(1 - t²).', -1.05, 1.05);
  }
  if (texCompact.includes('\\frac{1-t^2}{1+t^2}') || nameLow.includes('vạn năng cos')) {
    return makeIdentityLabSim(115, 0.8, 'Công thức vạn năng theo t = tan(x/2): cos(x) ≡ (1 - t²)/(1 + t²).', -2.4, 2.4);
  }
  if (texCompact.includes('\\frac{2t}{1+t^2}') || nameLow.includes('vạn năng sin') || hay.includes('theo t = \\tan')) {
    return makeIdentityLabSim(13, 0.8, 'Biểu diễn theo t = tan(x/2): sin(x) ≡ 2t/(1+t²).');
  }
  if (hay.includes('cung đối') || hay.includes('(-\\alpha)')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_symmetry',
      defaultCamera: 'top',
      params: [
        { key: 'alphaDeg', label: 'Góc α', min: 15, max: 75, step: 5, defaultValue: 35, unit: '°' },
        { key: 'mode', label: 'Phép đối xứng', min: 0, max: 3, step: 1, defaultValue: 0 },
      ],
      preset: { alphaDeg: 35, mode: 0 },
      sandboxHint: 'Cung đối (-α): đối xứng qua trục Ox nên cos(-α) = cos α, sin(-α) = -sin α.',
    };
  }
  if (hay.includes('cung bù') || hay.includes('\\pi - \\alpha')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_symmetry',
      defaultCamera: 'top',
      params: [
        { key: 'alphaDeg', label: 'Góc α', min: 15, max: 75, step: 5, defaultValue: 35, unit: '°' },
        { key: 'mode', label: 'Phép đối xứng', min: 0, max: 3, step: 1, defaultValue: 1 },
      ],
      preset: { alphaDeg: 35, mode: 1 },
      sandboxHint: 'Cung bù (π - α): đối xứng qua trục Oy nên sin(π - α) = sin α.',
    };
  }
  if (hay.includes('cung phụ') || hay.includes('\\frac{\\pi}{2} -')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_symmetry',
      defaultCamera: 'top',
      params: [
        { key: 'alphaDeg', label: 'Góc α', min: 15, max: 75, step: 5, defaultValue: 30, unit: '°' },
        { key: 'mode', label: 'Phép đối xứng', min: 0, max: 3, step: 1, defaultValue: 2 },
      ],
      preset: { alphaDeg: 30, mode: 2 },
      sandboxHint: 'Cung phụ (π/2 - α): đối xứng qua đường y = x nên sin ↔ cos, tan ↔ cot.',
    };
  }
  if (nameLow.includes('hơn kém π/2') || texCompact.includes('\\frac{\\pi}{2}+\\alpha')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_symmetry',
      defaultCamera: 'top',
      params: [
        { key: 'alphaDeg', label: 'Góc α', min: 15, max: 75, step: 5, defaultValue: 35, unit: '°' },
        { key: 'mode', label: 'Phép đối xứng (0–4)', min: 0, max: 4, step: 1, defaultValue: 4 },
      ],
      preset: { alphaDeg: 35, mode: 4 },
      sandboxHint: 'Hơn kém π/2 (90° + α): xoay ngược chiều kim đồng hồ 90° nên sin(π/2 + α) = cos α, cos(π/2 + α) = -sin α.',
    };
  }
  if (hay.includes('hơn kém') || hay.includes('\\pi + \\alpha')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_symmetry',
      defaultCamera: 'top',
      params: [
        { key: 'alphaDeg', label: 'Góc α', min: 15, max: 75, step: 5, defaultValue: 40, unit: '°' },
        { key: 'mode', label: 'Phép đối xứng (0–4)', min: 0, max: 4, step: 1, defaultValue: 3 },
      ],
      preset: { alphaDeg: 40, mode: 3 },
      sandboxHint: 'Hơn kém π: đối xứng qua gốc O nên tan(π + α) = tan α.',
    };
  }
  if (!nameLow.includes('giới hạn') && (hay.includes('\\cos x =') || (hay.includes('phương trình') && hay.includes('cos')))) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_eq_circle',
      defaultCamera: 'top',
      params: [
        { key: 'mVal', label: 'Giá trị m', min: -1, max: 1, step: 0.1, defaultValue: 0.5 },
        { key: 'eqMode', label: 'Hàm (0: sin, 1: cos)', min: 0, max: 1, step: 1, defaultValue: 1 },
      ],
      preset: { mVal: 0.5, eqMode: 1 },
      sandboxHint: 'Đường thẳng x = m cắt đường tròn đơn vị tại 2 họ nghiệm ±α + k2π.',
    };
  }
  if (!nameLow.includes('giới hạn') && (hay.includes('\\sin x =') || (hay.includes('phương trình') && hay.includes('sin')))) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_eq_circle',
      defaultCamera: 'top',
      params: [
        { key: 'mVal', label: 'Giá trị m', min: -1, max: 1, step: 0.1, defaultValue: 0.5 },
        { key: 'eqMode', label: 'Hàm (0: sin, 1: cos)', min: 0, max: 1, step: 1, defaultValue: 0 },
      ],
      preset: { mVal: 0.5, eqMode: 0 },
      sandboxHint: 'Đường thẳng y = m cắt đường tròn đơn vị tại 2 họ nghiệm α + k2π và π - α + k2π.',
    };
  }

  // =========================================================================
  // SECTION E: ALGEBRAIC IDENTITIES, LOGARITHMS, COMPLEX, PROBABILITY, MATRICES
  // =========================================================================
  // 1) Degree-4 binomials (a ± b)^4 -> Pascal's Triangle Row 4 (1, 4, 6, 4, 1)
  if (lesson.branch === 'algebra' && (texCompact.includes('(a+b)^4') || texCompact.includes('(a-b)^4'))) {
    return {
      sandboxKind: 'number_theory_3d',
      sandboxVariant: 'pascal_newton',
      defaultCamera: 'front',
      params: [
        { key: 'n', label: 'Bậc khai triển n', min: 2, max: 7, step: 1, defaultValue: 4 },
      ],
      preset: { n: 4 },
      sandboxHint: 'Hàng n = 4 của Tam giác Pascal cho đúng bộ hệ số khai triển (a ± b)⁴: 1, 4, 6, 4, 1.',
    };
  }
  // 2) Specialized degree-4 algebraic factorizations (Sophie Germain, a^4 - b^4, x^4 + x^2 + 1)
  if (lesson.branch === 'algebra' && (nameLow.includes('sophie germain') || texCompact.includes('a^4+4b^4') || texCompact.includes('x^4+4y^4'))) {
    return makeIdentityLabSim(110, 0.8, 'Đẳng thức Sophie Germain: x⁴ + 4 ≡ (x² - 2x + 2)(x² + 2x + 2) (tại b = 1).', -1.5, 1.5);
  }
  if (lesson.branch === 'algebra' && (texCompact.includes('a^4-b^4') || nameLow.includes('lũy thừa bậc 4'))) {
    return makeIdentityLabSim(109, 1.2, 'Phân tích hiệu lũy thừa bậc 4: x⁴ - 1 ≡ (x - 1)(x + 1)(x² + 1) (tại b = 1).', -1.55, 1.55);
  }
  if (lesson.branch === 'algebra' && texCompact.includes('x^4+x^2+1')) {
    return makeIdentityLabSim(111, 0.9, 'Thêm bớt hạng tử: x⁴ + x² + 1 ≡ (x² - x + 1)(x² + x + 1).', -1.5, 1.5);
  }
  // 3) 3-variable identities MUST be checked BEFORE 2-variable identities!
  if (
    lesson.branch === 'algebra' &&
    lesson.sandboxKind !== 'inequality_3d' &&
    (texCompact.includes('(a+b+c)^2=') || (nameLow.includes('bình phương 3 số')))
  ) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'square_abc',
      defaultCamera: 'top',
      params: [
        { key: 'a', label: 'Cạnh a', min: 1, max: 5, step: 0.5, defaultValue: 3 },
        { key: 'b', label: 'Cạnh b', min: 1, max: 4, step: 0.5, defaultValue: 2 },
        { key: 'c', label: 'Cạnh c', min: 0.5, max: 3.5, step: 0.5, defaultValue: 1.5 },
        { key: 'explode', label: 'Tách 9 mảnh 3×3', min: 0, max: 100, step: 5, defaultValue: 30, unit: '%' },
      ],
      preset: { a: 3, b: 2, c: 1.5, explode: 30 },
      sandboxHint: 'Hình vuông cạnh (a + b + c) tách thành đúng 9 mảnh 2D: a² + b² + c² + 2ab + 2bc + 2ca.',
    };
  }
  if (
    lesson.branch === 'algebra' &&
    (texCompact.includes('a^3+b^3+c^3-3abc') || texCompact.includes('a^3+b^3+c^3=3abc') || nameLow.includes('hđt gauss 3'))
  ) {
    const isZeroPreset = nameLow.includes('a + b + c = 0') || texCompact.includes('a+b+c=0');
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'gauss_3cubes',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Biến a', min: -3, max: 3.5, step: 0.5, defaultValue: isZeroPreset ? 2 : 2.5 },
        { key: 'b', label: 'Biến b', min: -3, max: 3.5, step: 0.5, defaultValue: isZeroPreset ? 1 : 1.5 },
        { key: 'c', label: 'Biến c', min: -3, max: 3.5, step: 0.5, defaultValue: isZeroPreset ? -3 : 1 },
        { key: 'mode', label: 'Chế độ (0: Gauss, 1: (a+b+c)³)', min: 0, max: 1, step: 1, defaultValue: 0 },
      ],
      preset: { a: isZeroPreset ? 2 : 2.5, b: isZeroPreset ? 1 : 1.5, c: isZeroPreset ? -3 : 1, mode: 0 },
      sandboxHint: 'Kiểm chứng 3D hằng đẳng thức Gauss 3 biến: thử đặt a + b + c = 0 hoặc a = b = c để thấy a³ + b³ + c³ = 3abc!',
    };
  }
  if (
    lesson.branch === 'algebra' &&
    (texCompact.includes('a^2+b^2+c^2-ab-bc-ca') || (nameLow.includes('lagrange') && nameLow.includes('hoàn thành bình phương')))
  ) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'lagrange_sq_abc',
      defaultCamera: 'top',
      params: [
        { key: 'a', label: 'Biến a', min: 0.5, max: 5, step: 0.5, defaultValue: 4 },
        { key: 'b', label: 'Biến b', min: 0.5, max: 5, step: 0.5, defaultValue: 2.5 },
        { key: 'c', label: 'Biến c', min: 0.5, max: 5, step: 0.5, defaultValue: 1.5 },
      ],
      preset: { a: 4, b: 2.5, c: 1.5 },
      sandboxHint: 'Ba hình vuông (a-b)², (b-c)², (c-a)² luôn không âm ⇒ tổng chia đôi ≥ 0; kéo a = b = c để thấy dấu bằng!',
    };
  }
  if (lesson.branch === 'algebra' && texCompact.includes('(a+b+c)^3')) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'gauss_3cubes',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Biến a', min: 0.5, max: 3, step: 0.5, defaultValue: 2 },
        { key: 'b', label: 'Biến b', min: 0.5, max: 3, step: 0.5, defaultValue: 1.5 },
        { key: 'c', label: 'Biến c', min: 0.5, max: 3, step: 0.5, defaultValue: 1 },
        { key: 'mode', label: 'Chế độ (0: Gauss, 1: (a+b+c)³)', min: 0, max: 1, step: 1, defaultValue: 1 },
      ],
      preset: { a: 2, b: 1.5, c: 1, mode: 1 },
      sandboxHint: 'Kiểm chứng 3D khai triển lập phương 3 biến: (a+b+c)³ = a³ + b³ + c³ + 3(a+b)(b+c)(c+a).',
    };
  }
  // 4) Sum & Difference of TWO Cubes (a^3 + b^3 and a^3 - b^3) MUST be checked BEFORE (a ± b)^3!
  if (
    lesson.branch === 'algebra' &&
    (nameLow.includes('tổng hai lập phương') ||
      nameLow.includes('hđt 6') ||
      (texCompact.startsWith('a^3+b^3=') && !texCompact.includes('c^3')))
  ) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'a3_plus_b3',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Cạnh a', min: 1.5, max: 3.5, step: 0.5, defaultValue: 2.5 },
        { key: 'b', label: 'Cạnh b', min: 0.8, max: 2.2, step: 0.2, defaultValue: 1.4 },
        { key: 'explode', label: 'Tách khối 3D', min: 0, max: 100, step: 5, defaultValue: 45, unit: '%' },
      ],
      preset: { a: 2.5, b: 1.4, explode: 45 },
      sandboxHint: 'Đối chiếu 3D: tổng 2 khối lập phương a³ + b³ bằng đúng lăng trụ cao (a + b) có diện tích đáy (a² - ab + b²).',
    };
  }
  if (
    lesson.branch === 'algebra' &&
    (nameLow.includes('hiệu hai lập phương') ||
      nameLow.includes('hđt 7') ||
      (texCompact.startsWith('a^3-b^3=') && !texCompact.includes('c^3')))
  ) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'a3_minus_b3',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Cạnh a', min: 2, max: 4, step: 0.5, defaultValue: 3 },
        { key: 'b', label: 'Cạnh b', min: 0.8, max: 2, step: 0.2, defaultValue: 1.4 },
        { key: 'explode', label: 'Tách 3 khối hộp', min: 0, max: 100, step: 5, defaultValue: 50, unit: '%' },
      ],
      preset: { a: 3, b: 1.4, explode: 50 },
      sandboxHint: 'Tách phần a³ - b³ thành 3 khối hộp có chung chiều dày (a - b): (a - b)(a² + ab + b²).',
    };
  }
  // 5) Compound 2-var identities linking (a+b)^2 and (a-b)^2 with 4ab
  if (
    lesson.branch === 'algebra' &&
    lesson.sandboxKind !== 'inequality_3d' &&
    (texCompact.includes('4ab') || (texCompact.includes('(a+b)^2') && texCompact.includes('(a-b)^2')))
  ) {
    const isSumMode = texCompact.includes('(a+b)^2+(a-b)^2') && !texCompact.includes('(a+b)^2-(a-b)^2');
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'four_ab_frame',
      defaultCamera: 'top',
      params: [
        { key: 'a', label: 'Cạnh a', min: 1.5, max: 5, step: 0.5, defaultValue: 4 },
        { key: 'b', label: 'Cạnh b', min: 1, max: 4.5, step: 0.5, defaultValue: 1.5 },
        { key: 'explode', label: 'Tách 4 HCN ab', min: 0, max: 100, step: 5, defaultValue: 20, unit: '%' },
        { key: 'mode', label: 'Chế độ (0: Hiệu 4ab, 1: Tổng 2(a²+b²))', min: 0, max: 1, step: 1, defaultValue: isSumMode ? 1 : 0 },
      ],
      preset: { a: 4, b: 1.5, explode: 20, mode: isSumMode ? 1 : 0 },
      sandboxHint: '4 hình chữ nhật ab xếp chong chóng bao quanh hình vuông lõi (a - b)² bên trong (a + b)² ⇒ (a+b)² - (a-b)² = 4ab và (a+b)² ≥ 4ab!',
    };
  }
  if (hay.includes('(a+b)^3') || hay.includes('(a + b)^3') || nameLow.includes('lập phương một tổng')) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'cube_ab',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Cạnh a', min: 1.5, max: 3.5, step: 0.5, defaultValue: 2.5 },
        { key: 'b', label: 'Cạnh b', min: 0.8, max: 2, step: 0.2, defaultValue: 1.2 },
        { key: 'explode', label: 'Tách 8 khối 3D', min: 0, max: 100, step: 5, defaultValue: 55, unit: '%' },
      ],
      preset: { a: 2.5, b: 1.2, explode: 55 },
      sandboxHint: 'Tách bung khối lập phương (a+b)³ thành đúng 8 khối con a³ + 3a²b + 3ab² + b³.',
    };
  }
  if (hay.includes('(a-b)^3') || hay.includes('(a - b)^3') || nameLow.includes('lập phương một hiệu')) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'cube_diff_ab',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Cạnh lớn a', min: 2, max: 4.5, step: 0.5, defaultValue: 3.5 },
        { key: 'b', label: 'Cạnh gọt b', min: 0.5, max: 2, step: 0.5, defaultValue: 1.0 },
        { key: 'explode', label: 'Tách bù trừ 3D', min: 0, max: 100, step: 5, defaultValue: 55, unit: '%' },
      ],
      preset: { a: 3.5, b: 1.0, explode: 55 },
      sandboxHint: 'Bù-trừ 3D trên lập phương cạnh a: lõi (a-b)³ = a³ − 3a²b + 3ab² − b³.',
    };
  }
  if (
    lesson.branch === 'algebra' &&
    lesson.sandboxKind !== 'inequality_3d' &&
    !texCompact.includes('\\le') &&
    (hay.includes('(a+b)^2') || hay.includes('(a + b)^2') || nameLow.includes('bình phương một tổng'))
  ) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'square_ab',
      defaultCamera: 'top',
      params: [
        { key: 'a', label: 'Cạnh a', min: 1, max: 5, step: 0.5, defaultValue: 3 },
        { key: 'b', label: 'Cạnh b', min: 1, max: 4, step: 0.5, defaultValue: 2 },
        { key: 'explode', label: 'Tách 4 mảnh', min: 0, max: 100, step: 5, defaultValue: 35, unit: '%' },
      ],
      preset: { a: 3, b: 2, explode: 35 },
      sandboxHint: 'Tách hình vuông cạnh (a+b) thành a² + 2ab + b² trên mặt phẳng 2D.',
    };
  }
  if (
    lesson.branch === 'algebra' &&
    lesson.sandboxKind !== 'inequality_3d' &&
    !nameLow.includes('finsler') &&
    !nameLow.includes('weitzenböck') &&
    (hay.includes('(a-b)^2') || hay.includes('(a - b)^2') || nameLow.includes('bình phương một hiệu'))
  ) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'diff_square_ab',
      defaultCamera: 'top',
      params: [
        { key: 'a', label: 'Cạnh lớn a', min: 2, max: 6, step: 0.5, defaultValue: 4.5 },
        { key: 'b', label: 'Cạnh bớt b', min: 0.5, max: 3, step: 0.5, defaultValue: 1.5 },
        { key: 'explode', label: 'Tách mảnh', min: 0, max: 100, step: 5, defaultValue: 35, unit: '%' },
      ],
      preset: { a: 4.5, b: 1.5, explode: 35 },
      sandboxHint: 'Trực quan hóa (a - b)² = a² - 2ab + b² bằng cắt ghép diện tích 2D.',
    };
  }
  if (
    lesson.branch === 'algebra' &&
    lesson.sandboxKind !== 'inequality_3d' &&
    (hay.includes('a^2 - b^2') || nameLow.includes('hiệu hai bình phương'))
  ) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'a2_minus_b2',
      defaultCamera: 'top',
      params: [
        { key: 'a', label: 'Cạnh a', min: 2, max: 6, step: 0.5, defaultValue: 4.5 },
        { key: 'b', label: 'Cạnh b', min: 1, max: 3.5, step: 0.5, defaultValue: 2 },
        { key: 'morph', label: 'Ghép thành HCN (a-b)(a+b)', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
      ],
      preset: { a: 4.5, b: 2, morph: 65 },
      sandboxHint: 'Kéo thanh Ghép để thấy phần a² - b² biến thành hình chữ nhật (a-b)(a+b).',
    };
  }
  if (
    !nameLow.includes('giới hạn') &&
    !nameLow.includes('vô cùng bé') &&
    !nameLow.includes('lãi kép') &&
    !nameLow.includes('phân rã') &&
    !nameLow.includes('hyperbolic') &&
    !nameLow.includes('định nghĩa') &&
    !nameLow.includes('giá trị cơ bản') &&
    !nameLow.includes('bpt') &&
    !nameLow.includes('logarit hóa') &&
    (hay.includes('\\log') || hay.includes('\\ln(') || nameLow.includes('logarit'))
  ) {
    if (nameLow.includes('đổi cơ số') || nameLow.includes('dây chuyền')) {
      return makeIdentityLabSim(106, 1.6, 'Đổi cơ số logarit: log₂(x) ≡ ln(x) / ln(2) trên toàn miền x > 0.', 0.3, 3.3);
    }
    if (nameLow.includes('lũy thừa') || hay.includes('x^{\\alpha}') || texCompact.includes('u^{2k}')) {
      return makeIdentityLabSim(105, 1.6, 'Quy tắc lũy thừa logarit: ln(x²) ≡ 2·ln(x) với mọi x > 0.', 0.35, 3.3);
    }
    if (nameLow.includes('thương') && !nameLow.includes('tích')) {
      return makeIdentityLabSim(104, 1.8, 'Logarit của thương: ln(x/2) ≡ ln(x) - ln(2).', 0.3, 3.3);
    }
    if (nameLow.includes('tích') || texCompact.includes('(xy)') || texCompact.includes('(ab)') || texCompact.includes('ln(2x)')) {
      return makeIdentityLabSim(14, 1.5, 'Quy tắc logarit của tích: ln(2x) ≡ ln(2) + ln(x) tịnh tiến đều theo trục tung.', 0.25, 3.3);
    }
  }
  if (hay.includes('moivre') || hay.includes('e^{i') || nameLow.includes('số phức') || nameLow.includes('môđun')) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'complex_spiral',
      defaultCamera: '3d',
      params: [
        { key: 'r', label: 'Môđun r', min: 0.8, max: 1.5, step: 0.1, defaultValue: 1.1 },
        { key: 'phiDeg', label: 'Argument φ', min: 15, max: 90, step: 5, defaultValue: 45, unit: '°' },
        { key: 'nMax', label: 'Số mũ n', min: 2, max: 8, step: 1, defaultValue: 5 },
      ],
      preset: { r: 1.1, phiDeg: 45, nMax: 5 },
      sandboxHint: 'Mặt phẳng phức 3D: lũy thừa zⁿ xoay góc n·φ và phóng đại môđun rⁿ.',
    };
  }
  if (
    hay.includes('phân phối chuẩn') ||
    hay.includes('chuông gauss') ||
    hay.includes('độ lệch chuẩn') ||
    hay.includes('z-score') ||
    (hay.includes('gauss') && (lesson.id.includes('normal') || nameLow.includes('chuẩn')))
  ) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'normal_gauss_3d',
      defaultCamera: 'front',
      params: [
        { key: 'mu', label: 'Trung bình μ', min: -1.5, max: 1.5, step: 0.25, defaultValue: 0 },
        { key: 'sigma', label: 'Độ lệch chuẩn σ', min: 0.5, max: 1.6, step: 0.1, defaultValue: 1 },
        { key: 'bandK', label: 'Khoảng ±kσ', min: 1, max: 3, step: 1, defaultValue: 2 },
      ],
      preset: { mu: 0, sigma: 1, bandK: 2 },
      sandboxHint: 'Đường cong hình chuông Gauss với quy tắc thực nghiệm 68% - 95% - 99.7%.',
    };
  }
  if (hay.includes('bayes') || nameLow.includes('xác suất có điều kiện') || nameLow.includes('xác suất toàn phần')) {
    return {
      sandboxKind: 'fraction_3d',
      sandboxVariant: 'bayes_blocks',
      defaultCamera: '3d',
      params: [
        { key: 'pA', label: 'P(A) (%)', min: 10, max: 90, step: 5, defaultValue: 40, unit: '%' },
        { key: 'pBGivenA', label: 'P(B|A) (%)', min: 10, max: 95, step: 5, defaultValue: 80, unit: '%' },
        { key: 'pBGivenNotA', label: 'P(B|¬A) (%)', min: 5, max: 60, step: 5, defaultValue: 15, unit: '%' },
      ],
      preset: { pA: 40, pBGivenA: 80, pBGivenNotA: 15 },
      sandboxHint: 'Không gian mẫu 100 khối 3D phân vùng xác suất có điều kiện và định lý Bayes.',
    };
  }
  if (hay.includes('bernoulli') || (nameLow.includes('nhị thức') && nameLow.includes('xác suất'))) {
    return {
      sandboxKind: 'blocks_3d',
      sandboxVariant: 'bernoulli_bars',
      defaultCamera: '3d',
      params: [
        { key: 'n', label: 'Số phép thử n', min: 4, max: 12, step: 1, defaultValue: 8 },
        { key: 'pProb', label: 'Xác suất p', min: 0.1, max: 0.9, step: 0.1, defaultValue: 0.5 },
        { key: 'kTarget', label: 'Số thành công k', min: 0, max: 8, step: 1, defaultValue: 4 },
      ],
      preset: { n: 8, pProb: 0.5, kTarget: 4 },
      sandboxHint: 'Biểu đồ cột 3D phân phối nhị thức Bernoulli P(X = k).',
    };
  }
  if (hay.includes('\\det') || nameLow.includes('ma trận') || nameLow.includes('định thức') || nameLow.includes('cramer')) {
    return {
      sandboxKind: 'vector_3d',
      sandboxVariant: 'matrix_det_3d',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'a₁₁', min: 0.5, max: 3, step: 0.25, defaultValue: 2 },
        { key: 'b', label: 'a₁₂', min: -1.5, max: 2, step: 0.25, defaultValue: 0.75 },
        { key: 'c', label: 'a₂₁', min: -1.5, max: 2, step: 0.25, defaultValue: 0.5 },
        { key: 'd', label: 'a₂₂', min: 0.5, max: 3, step: 0.25, defaultValue: 1.75 },
        { key: 'morphPct', label: 'Biến hình tuyến tính', min: 0, max: 100, step: 5, defaultValue: 85, unit: '%' },
      ],
      preset: { a: 2, b: 0.75, c: 0.5, d: 1.75, morphPct: 85 },
      sandboxHint: 'Định thức |det(A)| chính là hệ số phóng đại diện tích hình bình hành ảnh 2D.',
    };
  }

  // =========================================================================
  // SECTION F: GEOMETRY 2D & 3D (Oxyz, Circles, Conics, Pythagoras)
  // =========================================================================
  if (nameLow.includes('quạt') || nameLow.includes('viên phân') || (nameLow.includes('độ dài cung') && !isCalcLesson)) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'sector_segment_3d',
      defaultCamera: 'top',
      params: [
        { key: 'r', label: 'Bán kính R', min: 1.2, max: 3, step: 0.2, defaultValue: 2.2 },
        { key: 'deg', label: 'Góc ở tâm α', min: 30, max: 170, step: 10, defaultValue: 110, unit: '°' },
      ],
      preset: { r: 2.2, deg: 110 },
      sandboxHint: 'Hình quạt tròn và hình viên phân: S_vp = S_quạt - S_tam giác.',
    };
  }
  if (
    nameLow.includes('nội tiếp') &&
    !nameLow.includes('tứ diện') &&
    !nameLow.includes('đa diện') &&
    !nameLow.includes('mặt cầu') &&
    !nameLow.includes('chiều cao') &&
    !nameLow.includes('tiếp điểm') &&
    !nameLow.includes('mixtilinear')
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'inscribed_angle',
      defaultCamera: 'top',
      params: [
        { key: 'arcDeg', label: 'Số đo cung', min: 40, max: 160, step: 10, defaultValue: 100, unit: '°' },
        { key: 'mPosDeg', label: 'Vị trí đỉnh M', min: 160, max: 260, step: 10, defaultValue: 210, unit: '°' },
      ],
      preset: { arcDeg: 100, mPosDeg: 210 },
      sandboxHint: 'Góc nội tiếp luôn bằng nửa góc ở tâm cùng chắn một cung.',
    };
  }
  if (nameLow.includes('phương tích') || nameLow.includes('cát tuyến')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'power_of_point',
      defaultCamera: 'top',
      params: [
        { key: 'r', label: 'Bán kính R', min: 1.4, max: 2.6, step: 0.2, defaultValue: 2.0 },
        { key: 'distP', label: 'Khoảng cách PO', min: 2.6, max: 4.5, step: 0.2, defaultValue: 3.4 },
        { key: 'secantDeg', label: 'Góc cát tuyến', min: -25, max: 25, step: 5, defaultValue: 10, unit: '°' },
      ],
      preset: { r: 2.0, distP: 3.4, secantDeg: 10 },
      sandboxHint: 'Phương tích của điểm P với đường tròn: PA·PB = PT² = PO² - R².',
    };
  }
  if (nameLow.includes('hyperbol') && !nameLow.includes('hyperbolic') && !lesson.id.includes('inverse-prop')) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'conic_sections_3d',
      defaultCamera: '3d',
      params: [
        { key: 'tiltDeg', label: 'Góc cắt mặt phẳng', min: 0, max: 80, step: 2, defaultValue: 72, unit: '°' },
        { key: 'planeY', label: 'Cao độ mặt cắt', min: 0.4, max: 2.0, step: 0.2, defaultValue: 1.2 },
      ],
      preset: { tiltDeg: 72, planeY: 1.2 },
      sandboxHint: 'Mặt phẳng cắt cả hai tầng mặt nón đôi tạo thành thiết diện Hypebol.',
    };
  }
  if (nameLow.includes('parabol') && (hay.includes('tiêu') || hay.includes('2px') || hay.includes('conic'))) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'conic_sections_3d',
      defaultCamera: '3d',
      params: [
        { key: 'tiltDeg', label: 'Góc cắt mặt phẳng', min: 0, max: 80, step: 2, defaultValue: 45, unit: '°' },
        { key: 'planeY', label: 'Cao độ mặt cắt', min: 0.4, max: 2.0, step: 0.2, defaultValue: 1.2 },
      ],
      preset: { tiltDeg: 45, planeY: 1.2 },
      sandboxHint: 'Mặt phẳng song song đường sinh mặt nón (45°) tạo thành thiết diện Parabol.',
    };
  }
  if (nameLow.includes('elip') && lesson.id !== 'g10-geo-ellipse') {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'conic_sections_3d',
      defaultCamera: '3d',
      params: [
        { key: 'tiltDeg', label: 'Góc cắt mặt phẳng', min: 0, max: 80, step: 2, defaultValue: 22, unit: '°' },
        { key: 'planeY', label: 'Cao độ mặt cắt', min: 0.4, max: 2.0, step: 0.2, defaultValue: 1.2 },
      ],
      preset: { tiltDeg: 22, planeY: 1.2 },
      sandboxHint: 'Mặt phẳng cắt nghiêng qua một tầng mặt nón tạo thành thiết diện Elip.',
    };
  }
  if (lesson.id !== 'g12-geo-skew-lines' && (nameLow.includes('tích có hướng') || hay.includes('[\\vec'))) {
    return {
      sandboxKind: 'vector_3d',
      sandboxVariant: 'cross_3d',
      defaultCamera: '3d',
      params: [
        { key: 'ux', label: 'u_x', min: 0.5, max: 3.5, step: 0.5, defaultValue: 2.5 },
        { key: 'uy', label: 'u_y', min: -2, max: 2, step: 0.5, defaultValue: 0.5 },
        { key: 'vx', label: 'v_x', min: -2, max: 2, step: 0.5, defaultValue: 0.5 },
        { key: 'vz', label: 'v_z', min: 0.5, max: 3.5, step: 0.5, defaultValue: 2.5 },
      ],
      preset: { ux: 2.5, uy: 0.5, vx: 0.5, vz: 2.5 },
      sandboxHint: 'Tích có hướng [u, v] vuông góc với cả u, v và có độ dài bằng diện tích hình bình hành.',
    };
  }
  if (nameLow.includes('mặt cầu') && (hay.includes('(x-') || hay.includes('oxyz') || lesson.grade === 12)) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'oxyz_sphere_plane',
      defaultCamera: '3d',
      params: [
        { key: 'r', label: 'Bán kính R', min: 1.5, max: 3, step: 0.25, defaultValue: 2.5 },
        { key: 'planeH', label: 'Khoảng cách d(I, P)', min: 0, max: 3, step: 0.25, defaultValue: 1.25 },
      ],
      preset: { r: 2.5, planeH: 1.25 },
      sandboxHint: 'Giao tuyến mặt cầu và mặt phẳng trong Oxyz: r² = R² - d².',
    };
  }
  if (nameLow.includes('pythagore 3d') || texCompact.includes('d^2=a^2+b^2+c^2')) {
    return {
      sandboxKind: 'pythagoras_3d',
      sandboxVariant: 'box_diag_3d',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Chiều dài a', min: 1.5, max: 6, step: 0.5, defaultValue: 4 },
        { key: 'b', label: 'Chiều rộng b', min: 1.5, max: 6, step: 0.5, defaultValue: 3 },
        { key: 'c', label: 'Chiều cao c', min: 1.5, max: 6, step: 0.5, defaultValue: 2.5 },
      ],
      preset: { a: 4, b: 3, c: 2.5 },
      sandboxHint: 'Định lý Pythagore 3D trong hình hộp chữ nhật: đường chéo không gian d² = (a² + b²) + c².',
    };
  }
  if (nameLow.includes('pythagore') && !nameLow.includes('đường tròn đơn vị') && !nameLow.includes('lượng giác')) {
    return {
      sandboxKind: 'pythagoras_3d',
      sandboxVariant: 'squares_proof',
      defaultCamera: 'top',
      params: [
        { key: 'a', label: 'Cạnh góc vuông a', min: 1.5, max: 5, step: 0.5, defaultValue: 3 },
        { key: 'b', label: 'Cạnh góc vuông b', min: 1.5, max: 5, step: 0.5, defaultValue: 4 },
        { key: 'proofMode', label: 'Mô hình CM (0–2)', min: 0, max: 2, step: 1, defaultValue: 0 },
      ],
      preset: { a: 3, b: 4, proofMode: 0 },
      sandboxHint: 'Tổng diện tích hai hình vuông dựng trên cạnh góc vuông bằng hình vuông cạnh huyền.',
    };
  }
  if (nameLow.includes('hình thang') && lesson.id !== 'g5-geo-trapezoid-proof' && lesson.id !== 'g6-geo-trapezoid') {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'trapezoid_proof',
      defaultCamera: 'top',
      params: [
        { key: 'a', label: 'Đáy lớn a', min: 3, max: 7, step: 0.5, defaultValue: 5.5 },
        { key: 'b', label: 'Đáy nhỏ b', min: 1.5, max: 4.5, step: 0.5, defaultValue: 2.5 },
        { key: 'h', label: 'Chiều cao h', min: 1.5, max: 4.5, step: 0.5, defaultValue: 3 },
        { key: 'flipCopy', label: 'Xoay ghép đôi 180°', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
      ],
      preset: { a: 5.5, b: 2.5, h: 3, flipCopy: 65 },
      sandboxHint: 'Nhân đôi hình thang và xoay 180° ghép thành hình bình hành đáy (a + b).',
    };
  }
  if (nameLow.includes('hình thoi') && lesson.id !== 'g4-geo-rhombus') {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'rhombus_proof',
      defaultCamera: 'top',
      params: [
        { key: 'd1', label: 'Đường chéo d₁', min: 2, max: 6, step: 0.5, defaultValue: 5 },
        { key: 'd2', label: 'Đường chéo d₂', min: 2, max: 5, step: 0.5, defaultValue: 3.5 },
        { key: 'foldPct', label: 'Cắt ghép HCN', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
      ],
      preset: { d1: 5, d2: 3.5, foldPct: 65 },
      sandboxHint: 'Cắt ghép 4 tam giác vuông của hình thoi tạo thành hình chữ nhật diện tích d₁·d₂/2.',
    };
  }

  // Thử dựng trực tiếp từ biểu thức trước khi chọn mô hình chung.
  return buildLessonFallbackSim(lesson, entry, entryIndex);
}
