/**
 * Universal Sub-Formula 3D Simulation Resolver for Master Math 3D.
 * Guarantees that 100% of formulas in every lesson's formula sheet have a
 * tailored, interactive Three.js 3D simulation & visual proof model.
 * Strictly zero emojis.
 */

import type {
  MathCameraPreset,
  MathFormulaEntry,
  MathLessonItem,
  MathParamDef,
  MathSandboxKind,
} from './types';

export interface ResolvedFormulaSim {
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
  hint: string
): ResolvedFormulaSim {
  return {
    sandboxKind: 'function_3d',
    sandboxVariant: 'formula_lab_3d',
    defaultCamera: '3d',
    params: [
      { key: 'mergePct', label: 'Chồng khít VT ≡ VP', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
      { key: 'x0', label: 'Điểm kiểm chứng x₀', min: -2.4, max: 2.4, step: 0.1, defaultValue: defaultX0 },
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
    defaultCamera: '3d',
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
  entryIndex: number
): ResolvedFormulaSim {
  const preset: Record<string, number> = {};
  for (const p of lesson.params) {
    preset[p.key] = p.defaultValue;
  }
  const adjustable = lesson.params.filter((p) => p.max > p.min);
  if (adjustable.length > 0) {
    const target = adjustable[entryIndex % adjustable.length];
    const fractions = [0.25, 0.55, 0.78, 0.4, 0.88, 0.65];
    const frac = fractions[entryIndex % fractions.length];
    const raw = target.min + (target.max - target.min) * frac;
    const snapped = Math.round((raw - target.min) / target.step) * target.step + target.min;
    preset[target.key] = Number(Math.max(target.min, Math.min(target.max, snapped)).toFixed(4));
  }
  return {
    sandboxKind: lesson.sandboxKind,
    sandboxVariant: lesson.sandboxVariant,
    defaultCamera: lesson.defaultCamera || '3d',
    params: lesson.params,
    preset,
    sandboxHint: `Đang mô phỏng 3D công thức: ${entry.name}. Kéo các thanh trượt để kiểm chứng trực quan.`,
  };
}

/**
 * Resolves ANY sub-formula entry into a live Three.js 3D simulation specification.
 */
export function resolveSubFormulaSim(
  lesson: MathLessonItem,
  entry: MathFormulaEntry,
  entryIndex: number
): ResolvedFormulaSim {
  // 1. Respect explicit hand-crafted sandbox presets on the formula entry first.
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
      sandboxHint: `Mô phỏng 3D trực tiếp: ${entry.name}. Kéo thanh trượt để quan sát sự biến thiên.`,
    };
  }

  const nameLow = entry.name.toLowerCase();
  const texLow = entry.tex.toLowerCase();
  const hay = `${nameLow} ${texLow}`;

  // 1a-0. Motion 3D exact routing (Single Car, Opposite Meet, Same-Direction Chase, River Current)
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
      sandboxHint: 'So sánh thuyền xuôi dòng (xanh, nhanh) và thuyền ngược dòng (đỏ, chậm) trên cùng dòng nước chảy.',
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
  if (nameLow.includes('hình lập phương') && lesson.id === 'g5-geo-box-3d') {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'box_3d',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Cạnh lập phương a', min: 1, max: 6, step: 1, defaultValue: 3 },
        { key: 'b', label: 'Cạnh b = a', min: 1, max: 6, step: 1, defaultValue: 3 },
        { key: 'c', label: 'Cạnh c = a', min: 1, max: 6, step: 1, defaultValue: 3 },
      ],
      preset: { a: 3, b: 3, c: 3 },
      sandboxHint: 'Hình lập phương 3D có 3 kích thước bằng nhau (a = b = c): S_xq = 4a², S_tp = 6a², V = a³.',
    };
  }
  if (nameLow.includes('lục giác đều')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'regular_polygon',
      defaultCamera: 'top',
      params: [
        { key: 'sides', label: 'Số cạnh (6: Lục giác đều)', min: 6, max: 6, step: 1, defaultValue: 6 },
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
  if (nameLow.includes('dirichlet') || nameLow.includes('chuồng')) {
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
  if (nameLow.includes('thales') || nameLow.includes('đồng dạng')) {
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
  if (nameLow.includes('tiếp tuyến và dây cung') || nameLow.includes('góc có đỉnh')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'tangent_chord',
      defaultCamera: 'top',
      params: [
        { key: 'arcDeg', label: 'Số đo cung AB', min: 40, max: 160, step: 10, defaultValue: 100, unit: '°' },
      ],
      preset: { arcDeg: 100 },
      sandboxHint: 'Góc tạo bởi tiếp tuyến và dây cung bằng nửa số đo cung bị chắn.',
    };
  }
  if (nameLow.includes('ptolemy')) {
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

  // 1a. Exact 2D Perimeter / Area / Shape Variant Proof Labs (HIGHEST PRIORITY so every sub-formula matches 1-to-1!)
  if (nameLow.includes('diện tích tam giác cơ bản')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'triangle_proof',
      defaultCamera: 'top',
      params: [
        { key: 'a', label: 'Đáy a', min: 3, max: 10, step: 1, defaultValue: 8, unit: 'cm' },
        { key: 'h', label: 'Chiều cao h', min: 2, max: 7, step: 0.5, defaultValue: 5, unit: 'cm' },
        { key: 'apexOffset', label: 'Độ lệch đỉnh', min: -3, max: 3, step: 0.5, defaultValue: 0 },
        { key: 'flipCopy', label: 'Ghép nhân đôi (%)', min: 0, max: 100, step: 5, defaultValue: 100, unit: '%' },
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
        { key: 'apexOffset', label: 'Đỉnh vuông góc tại B', min: -5, max: 5, step: 0.5, defaultValue: -3 },
        { key: 'flipCopy', label: 'Ghép thành HCN (%)', min: 0, max: 100, step: 5, defaultValue: 100, unit: '%' },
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
        { key: 'mode', label: 'Chế độ (1: Bán nguyệt)', min: 1, max: 1, step: 1, defaultValue: 1 },
      ],
      preset: { r: 2.0, mode: 1 },
      sandboxHint: 'Mô phỏng 2D phẳng chu vi nửa hình tròn: cung πr (xanh) + đường kính 2r (đỏ).',
    };
  }
  if (nameLow.includes('1/4 hình tròn') || nameLow.includes('góc phần tư')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'circle_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'r', label: 'Bán kính r', min: 1.0, max: 2.6, step: 0.1, defaultValue: 2.1 },
        { key: 'mode', label: 'Chế độ (2: 1/4 tròn)', min: 2, max: 2, step: 1, defaultValue: 2 },
      ],
      preset: { r: 2.1, mode: 2 },
      sandboxHint: 'Mô phỏng 2D phẳng chu vi góc phần tư: cung πr/2 (xanh) + 2 bán kính (đỏ).',
    };
  }
  if (
    (nameLow.includes('vành khăn') || nameLow.includes('annulus')) &&
    !nameLow.includes('thể tích') &&
    !nameLow.includes('tròn xoay') &&
    !lesson.id.includes('revolution') &&
    !lesson.id.includes('calc')
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'circle_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'r', label: 'Bán kính ngoài R', min: 1.4, max: 2.6, step: 0.1, defaultValue: 2.2 },
        { key: 'rIn', label: 'Bán kính trong r', min: 0.5, max: 1.8, step: 0.1, defaultValue: 1.2 },
        { key: 'mode', label: 'Chế độ (3: Vành khăn)', min: 3, max: 3, step: 1, defaultValue: 3 },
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
        { key: 'mode', label: 'Chế độ (4: Bóc vỏ)', min: 4, max: 4, step: 1, defaultValue: 4 },
      ],
      preset: { r: 2.0, mode: 4 },
      sandboxHint: 'Trải các vòng đồng tâm thành tam giác đáy 2πR, cao R để chứng minh S = πR².',
    };
  }
  if (
    (nameLow.includes('chu vi') && (nameLow.includes('archimedes') || nameLow.includes('bán kính') || nameLow.includes('hình tròn'))) ||
    hay.includes('2\\pi r')
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'circle_perimeter_lab',
      defaultCamera: 'front',
      params: [
        { key: 'r', label: 'Bán kính R', min: 1.0, max: 2.5, step: 0.1, defaultValue: 2.0 },
        { key: 'n', label: 'Số cạnh đa giác kẹp n', min: 4, max: 36, step: 2, defaultValue: 8 },
        { key: 'mode', label: 'Chế độ (0: Kẹp Archimedes)', min: 0, max: 0, step: 1, defaultValue: 0 },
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
        { key: 'mode', label: 'Chế độ (2: Chữ L)', min: 2, max: 2, step: 1, defaultValue: 2 },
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
        { key: 'mode', label: 'Chế độ (3: Đẳng chu)', min: 3, max: 3, step: 1, defaultValue: 3 },
      ],
      preset: { a: 5, mode: 3 },
      sandboxHint: 'Cố định chu vi P = 20: kéo a để thấy diện tích S đạt cực đại 25 tại hình vuông a = b = 5!',
    };
  }
  if (
    nameLow.includes('đường chéo') &&
    (nameLow.includes('chữ nhật') || nameLow.includes('vuông')) &&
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
        { key: 'mode', label: 'Chế độ (1: Đường chéo)', min: 1, max: 1, step: 1, defaultValue: 1 },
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
        { key: 'b', label: isSq ? 'Cạnh b = a' : 'Chiều rộng b', min: 2, max: 5, step: 0.5, defaultValue: isSq ? 4 : 3 },
        { key: 'unfold', label: 'Trải thẳng 4 cạnh', min: 0, max: 100, step: 5, defaultValue: 85, unit: '%' },
        { key: 'mode', label: 'Chế độ (0: Trải chu vi)', min: 0, max: 0, step: 1, defaultValue: 0 },
      ],
      preset: { a: isSq ? 4 : 5, b: isSq ? 4 : 3, unfold: 85, mode: 0 },
      sandboxHint: 'Trải thẳng 4 cạnh thành một đoạn dây duy nhất để thấy rõ P = 2(a + b).',
    };
  }
  if (nameLow.includes('s = p') || nameLow.includes('tâm nội tiếp i')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'triangle_variants_lab',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Cạnh a', min: 3, max: 7, step: 0.5, defaultValue: 5 },
        { key: 'b', label: 'Cạnh b', min: 3, max: 7, step: 0.5, defaultValue: 4 },
        { key: 'c', label: 'Cạnh c', min: 3, max: 7, step: 0.5, defaultValue: 6 },
        { key: 'mode', label: 'Chế độ (1: S = p·r)', min: 1, max: 1, step: 1, defaultValue: 1 },
      ],
      preset: { a: 5, b: 4, c: 6, mode: 1 },
      sandboxHint: 'Chia tam giác thành 3 tam giác con chung đỉnh I có cùng đường cao r → S = p·r.',
    };
  }
  if (nameLow.includes('tam giác đều')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'triangle_variants_lab',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Cạnh tam giác đều a', min: 2, max: 7, step: 0.5, defaultValue: 5 },
        { key: 'mode', label: 'Chế độ (2: Tam giác đều)', min: 2, max: 2, step: 1, defaultValue: 2 },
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
        { key: 'mode', label: 'Chế độ (3: Định lý Sin)', min: 3, max: 3, step: 1, defaultValue: 3 },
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
        { key: 'mode', label: 'Chế độ (0: Trải 3 cạnh)', min: 0, max: 0, step: 1, defaultValue: 0 },
      ],
      preset: { a: 5, b: 4, c: 6, mode: 0 },
      sandboxHint: 'Trải thẳng 3 cạnh tam giác thành 1 đoạn dây dài P = a + b + c.',
    };
  }

  // 1b. International Mathematical Olympiad (IMO) bespoke 3D visual proof engines
  if (
    lesson.branch === 'geometry' &&
    (nameLow.includes('nghịch đảo') || nameLow.includes('apollonius') || hay.includes('op^*')) &&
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
      sandboxHint: `Phép nghịch đảo 3D: ${entry.name}. Kéo điểm P để kiểm chứng OP·OP* = R².`,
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
      sandboxHint: `Mô hình 3D Euler & Feuerbach: ${entry.name}.`,
    };
  }
  if (nameLow.includes('đẳng phương') || nameLow.includes('casey') || nameLow.includes('monge') || nameLow.includes('trực giao')) {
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
      sandboxHint: `Tâm đẳng phương 3D: ${entry.name}.`,
    };
  }
  if (
    (nameLow.includes('simson') || nameLow.includes('steiner') || nameLow.includes('miquel') || nameLow.includes('bàn đạp')) &&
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
      sandboxHint: `Đường thẳng Simson & Điểm Miquel 3D: ${entry.name}.`,
    };
  }
  if (
    lesson.branch === 'geometry' &&
    (nameLow.includes('điều hòa') || nameLow.includes('đối cực') || nameLow.includes('la hire') || nameLow.includes('brokard') || nameLow.includes('pascal') || nameLow.includes('brianchon') || nameLow.includes('desargues'))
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
      sandboxHint: `Hàng điểm điều hòa & Cực-Đối cực 3D: ${entry.name}.`,
    };
  }
  if (
    (nameLow.includes('hölder') ||
      (nameLow.includes('minkowski') && !nameLow.includes('điểm lưới') && !nameLow.includes('lưới')) ||
      nameLow.includes('muirhead') ||
      nameLow.includes('karamata') ||
      nameLow.includes('schur') ||
      nameLow.includes('s.o.s') ||
      nameLow.includes('u.v.w') ||
      nameLow.includes('vasc'))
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
      sandboxHint: `Đa thức & Căn đơn vị 3D: ${entry.name}.`,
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
      sandboxHint: `Hyperbol nghiệm nguyên Pell 3D: ${entry.name}.`,
    };
  }
  if (
    (nameLow.includes('ramsey') ||
      nameLow.includes('turán') ||
      nameLow.includes('mantel') ||
      nameLow.includes('hall') ||
      nameLow.includes('dirac') ||
      (nameLow.includes('cayley') && !nameLow.includes('hamilton')) ||
      nameLow.includes('könig'))
  ) {
    return {
      sandboxKind: 'number_theory_3d',
      sandboxVariant: 'ramsey_turan_3d',
      defaultCamera: 'front',
      params: [
        { key: 'pattern', label: 'Kiểu tô màu K₆', min: 0, max: 5, step: 1, defaultValue: entryIndex % 6 },
      ],
      preset: { pattern: entryIndex % 6 },
      sandboxHint: `Đồ thị Olympic Ramsey & Turán 3D: ${entry.name}.`,
    };
  }
  if (
    ((nameLow.includes('catalan') && !nameLow.includes('mihăilescu') && !nameLow.includes('mihailescu')) ||
      nameLow.includes('burnside') ||
      nameLow.includes('stirling') ||
      nameLow.includes('phân hoạch') ||
      nameLow.includes('sperner') ||
      nameLow.includes('dilworth'))
  ) {
    return {
      sandboxKind: 'number_theory_3d',
      sandboxVariant: 'catalan_dyck_3d',
      defaultCamera: 'front',
      params: [
        { key: 'n', label: 'Bậc lưới Catalan n', min: 2, max: 5, step: 1, defaultValue: 3 + (entryIndex % 3) },
      ],
      preset: { n: 3 + (entryIndex % 3) },
      sandboxHint: `Lưới đường đi Dyck & Tổ hợp Olympic 3D: ${entry.name}.`,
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

  // 2. Trigonometry identities & equations
  if (hay.includes('\\sin 3') || hay.includes('sin(3') || hay.includes('nhân ba') && hay.includes('sin')) {
    return makeIdentityLabSim(1, 0.6, 'So sánh sóng 3D: sin(3x) trùng khít 3sin(x) - 4sin³(x) khi kéo Chồng khít 100%.');
  }
  if (hay.includes('\\cos 3') || hay.includes('cos(3') || (hay.includes('nhân ba') && hay.includes('cos'))) {
    return makeIdentityLabSim(2, 0.6, 'So sánh sóng 3D: cos(3x) trùng khít 4cos³(x) - 3cos(x).');
  }
  if (hay.includes('\\sin^3') || hay.includes('sin³')) {
    return makeIdentityLabSim(3, 0.8, 'Hạ bậc ba sin³(x) ≡ (3sin x - sin 3x)/4 trong không gian 3D.');
  }
  if (hay.includes('\\cos^3') || hay.includes('cos³')) {
    return makeIdentityLabSim(4, 0.8, 'Hạ bậc ba cos³(x) ≡ (3cos x + cos 3x)/4 trong không gian 3D.');
  }
  if (hay.includes('\\sin^4') || hay.includes('sin⁴')) {
    return makeIdentityLabSim(5, 0.7, 'Kiểm chứng 3D: sin⁴(x) + cos⁴(x) ≡ (3 + cos 4x)/4.');
  }
  if (hay.includes('\\sin^6') || hay.includes('sin⁶')) {
    return makeIdentityLabSim(6, 0.7, 'Kiểm chứng 3D: sin⁶(x) + cos⁶(x) ≡ (5 + 3cos 4x)/8.');
  }
  if (
    hay.includes('tích thành tổng') ||
    hay.includes('\\cos a\\cos b') ||
    hay.includes('\\sin a\\sin b') ||
    hay.includes('\\sin a\\cos b')
  ) {
    return makeIdentityLabSim(7, 0.9, 'Biến đổi tích thành tổng: kéo Chồng khít lên 100% để thấy 2 dải sóng nhập làm một.');
  }
  if (
    hay.includes('tổng thành tích') ||
    hay.includes('\\sin a + \\sin b') ||
    hay.includes('\\cos a + \\cos b') ||
    hay.includes('\\sin a - \\sin b')
  ) {
    return makeIdentityLabSim(8, 0.9, 'Biến đổi tổng thành tích: 2 sóng giao thoa trùng khít nhau hoàn toàn.');
  }
  if (hay.includes('\\sin x + \\cos x') || hay.includes('a\\sin x + b\\cos x') || hay.includes('\\sqrt{2}\\sin')) {
    return makeIdentityLabSim(9, 0.6, 'Tổng hợp dao động: sin(x) + cos(x) ≡ √2·sin(x + π/4).');
  }
  if (hay.includes('1 + \\tan^2') || hay.includes('1 + \\cot^2')) {
    return makeIdentityLabSim(10, 0.5, 'Hệ thức lượng giác cơ bản: 1 + tan²(x) ≡ 1/cos²(x).');
  }
  if (hay.includes('\\cos 2') || hay.includes('cos(2')) {
    return makeIdentityLabSim(11, 0.7, 'Công thức nhân đôi cos(2x) ≡ 2cos²(x) - 1.');
  }
  if (hay.includes('\\cos^2') && (hay.includes('hạ bậc') || hay.includes('\\frac{1+\\cos 2'))) {
    return makeIdentityLabSim(12, 0.7, 'Công thức hạ bậc cos²(x) ≡ (1 + cos 2x)/2.');
  }
  if (hay.includes('\\sin^2') && (hay.includes('hạ bậc') || hay.includes('\\frac{1-\\cos 2'))) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'trig_double_wave',
      defaultCamera: '3d',
      params: [
        { key: 'mergePct', label: 'Chồng khít 2 sóng', min: 0, max: 100, step: 5, defaultValue: 60, unit: '%' },
        { key: 'waveMode', label: 'Chế độ sóng (0: Hạ bậc)', min: 0, max: 1, step: 1, defaultValue: 0 },
      ],
      preset: { mergePct: 60, waveMode: 0 },
      sandboxHint: 'Sóng 3D chứng minh sin²(x) ≡ (1 - cos 2x)/2.',
    };
  }
  if (hay.includes('\\sin 2') || hay.includes('sin(2')) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'trig_double_wave',
      defaultCamera: '3d',
      params: [
        { key: 'mergePct', label: 'Chồng khít 2 sóng', min: 0, max: 100, step: 5, defaultValue: 60, unit: '%' },
        { key: 'waveMode', label: 'Chế độ sóng (1: sin 2x)', min: 0, max: 1, step: 1, defaultValue: 1 },
      ],
      preset: { mergePct: 60, waveMode: 1 },
      sandboxHint: 'Sóng 3D chứng minh sin(2x) ≡ 2sin(x)cos(x).',
    };
  }
  if (hay.includes('\\frac{2t}{1+t^2}') || hay.includes('\\frac{1-t^2}{1+t^2}') || hay.includes('theo t = \\tan')) {
    return makeIdentityLabSim(13, 0.8, 'Biểu diễn theo t = tan(x/2): sin(x) ≡ 2t/(1+t²).');
  }
  if (
    !nameLow.includes('tích phân') &&
    !nameLow.includes('nguyên hàm') &&
    (hay.includes('cung đối') || hay.includes('(-\\alpha)') || (hay.includes('(-x)') && (hay.includes('\\sin') || hay.includes('\\cos') || hay.includes('\\tan'))))
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_symmetry',
      defaultCamera: 'front',
      params: [
        { key: 'deg', label: 'Góc α', min: 15, max: 75, step: 5, defaultValue: 35, unit: '°' },
        { key: 'mode', label: 'Phép đối xứng (0: Đối)', min: 0, max: 3, step: 1, defaultValue: 0 },
      ],
      preset: { deg: 35, mode: 0 },
      sandboxHint: 'Cung đối (-α): đối xứng qua trục Ox nên cos(-α) = cos α, sin(-α) = -sin α.',
    };
  }
  if (hay.includes('cung bù') || hay.includes('\\pi - \\alpha') || hay.includes('\\pi - x')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_symmetry',
      defaultCamera: 'front',
      params: [
        { key: 'deg', label: 'Góc α', min: 15, max: 75, step: 5, defaultValue: 35, unit: '°' },
        { key: 'mode', label: 'Phép đối xứng (1: Bù)', min: 0, max: 3, step: 1, defaultValue: 1 },
      ],
      preset: { deg: 35, mode: 1 },
      sandboxHint: 'Cung bù (π - α): đối xứng qua trục Oy nên sin(π - α) = sin α.',
    };
  }
  if (hay.includes('cung phụ') || hay.includes('\\frac{\\pi}{2} -')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_symmetry',
      defaultCamera: 'front',
      params: [
        { key: 'deg', label: 'Góc α', min: 15, max: 75, step: 5, defaultValue: 30, unit: '°' },
        { key: 'mode', label: 'Phép đối xứng (2: Phụ)', min: 0, max: 3, step: 1, defaultValue: 2 },
      ],
      preset: { deg: 30, mode: 2 },
      sandboxHint: 'Cung phụ (π/2 - α): đối xứng qua đường y = x nên sin ↔ cos, tan ↔ cot.',
    };
  }
  if (hay.includes('hơn kém') || hay.includes('\\pi + \\alpha') || hay.includes('\\pi + x')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_symmetry',
      defaultCamera: 'front',
      params: [
        { key: 'deg', label: 'Góc α', min: 15, max: 75, step: 5, defaultValue: 40, unit: '°' },
        { key: 'mode', label: 'Phép đối xứng (3: Hơn kém π)', min: 0, max: 3, step: 1, defaultValue: 3 },
      ],
      preset: { deg: 40, mode: 3 },
      sandboxHint: 'Hơn kém π: đối xứng qua gốc O nên tan(π + α) = tan α.',
    };
  }
  if (
    !nameLow.includes('nguyên hàm') &&
    !nameLow.includes('tích phân') &&
    !nameLow.includes('thể tích') &&
    !nameLow.includes('tứ diện') &&
    !nameLow.includes('phân giác') &&
    (hay.includes('\\sin(a') || hay.includes('\\cos(a') || hay.includes('\\tan(a') || hay.includes('công thức cộng'))
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_sum_proof',
      defaultCamera: 'front',
      params: [
        { key: 'aDeg', label: 'Góc a', min: 15, max: 65, step: 5, defaultValue: 35, unit: '°' },
        { key: 'bDeg', label: 'Góc b', min: 10, max: 55, step: 5, defaultValue: 25, unit: '°' },
      ],
      preset: { aDeg: 35, bDeg: 25 },
      sandboxHint: 'Hình chữ nhật nội tiếp đường tròn đơn vị chứng minh trực quan công thức cộng góc.',
    };
  }
  if (
    !nameLow.includes('maclaurin') &&
    !nameLow.includes('taylor') &&
    !nameLow.includes('giới hạn') &&
    !nameLow.includes('nguyên hàm') &&
    (hay.includes('\\cos x =') || (hay.includes('phương trình') && hay.includes('cos')))
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_eq_circle',
      defaultCamera: 'front',
      params: [
        { key: 'm', label: 'Giá trị m', min: -1, max: 1, step: 0.1, defaultValue: 0.5 },
        { key: 'fnMode', label: 'Hàm (1: cos x = m)', min: 0, max: 1, step: 1, defaultValue: 1 },
      ],
      preset: { m: 0.5, fnMode: 1 },
      sandboxHint: 'Đường thẳng x = m cắt đường tròn đơn vị tại 2 điểm nghiệm ±α + k2π.',
    };
  }
  if (
    !nameLow.includes('maclaurin') &&
    !nameLow.includes('taylor') &&
    !nameLow.includes('giới hạn') &&
    !nameLow.includes('nguyên hàm') &&
    (hay.includes('\\sin x =') || (hay.includes('phương trình') && hay.includes('sin')))
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'trig_eq_circle',
      defaultCamera: 'front',
      params: [
        { key: 'm', label: 'Giá trị m', min: -1, max: 1, step: 0.1, defaultValue: 0.5 },
        { key: 'fnMode', label: 'Hàm (0: sin x = m)', min: 0, max: 1, step: 1, defaultValue: 0 },
      ],
      preset: { m: 0.5, fnMode: 0 },
      sandboxHint: 'Đường thẳng y = m cắt đường tròn đơn vị tại 2 họ nghiệm α + k2π và π - α + k2π.',
    };
  }

  // 3. Calculus: Taylor/Maclaurin, IBP, MVT, Revolution, Antiderivatives, Derivatives
  if (
    lesson.branch === 'algebra' &&
    (hay.includes('maclaurin') || hay.includes('taylor'))
  ) {
    if (hay.includes('e^x')) {
      return makeIdentityLabSim(15, 0.7, 'Khai triển Maclaurin 3D của eˣ: đa thức bậc 3 ôm sát đường cong quanh x = 0.');
    }
    if (hay.includes('\\cos x')) {
      return makeIdentityLabSim(16, 0.9, 'Khai triển Maclaurin 3D của cos(x) ≈ 1 - x²/2 + x⁴/24.');
    }
    if (hay.includes('\\ln(1+x)')) {
      return makeIdentityLabSim(17, 0.5, 'Khai triển Maclaurin 3D của ln(1+x) ≈ x - x²/2 + x³/3.');
    }
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'taylor_approx_3d',
      defaultCamera: '3d',
      params: [
        { key: 'degree', label: 'Bậc đa thức n', min: 1, max: 7, step: 2, defaultValue: 5 },
      ],
      preset: { degree: 5 },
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
      defaultCamera: '3d',
      params: [
        { key: 'uMax', label: 'Cận u', min: 1.5, max: 3.5, step: 0.2, defaultValue: 2.8 },
        { key: 'explode', label: 'Tách 2 vùng diện tích', min: 0, max: 100, step: 5, defaultValue: 40, unit: '%' },
      ],
      preset: { uMax: 2.8, explode: 40 },
      sandboxHint: 'Chứng minh tích phân từng phần bằng tổng 2 vùng diện tích hình chữ nhật u·v.',
    };
  }
  if (
    (hay.includes('rolle') ||
      hay.includes('giá trị trung bình') ||
      (hay.includes('lagrange') && (lesson.id.includes('calc') || lesson.id.includes('derivative') || nameLow.includes('mvt') || nameLow.includes('trung bình'))))
  ) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'lagrange_mvt_3d',
      defaultCamera: 'front',
      params: [
        { key: 'a', label: 'Đầu mút a', min: -2.2, max: -0.4, step: 0.2, defaultValue: -1.6 },
        { key: 'b', label: 'Đầu mút b', min: 0.6, max: 2.4, step: 0.2, defaultValue: 1.8 },
      ],
      preset: { a: -1.6, b: 1.8 },
      sandboxHint: 'Tiếp tuyến tại điểm c luôn song song với dây cung nối A(a, f(a)) và B(b, f(b)).',
    };
  }
  if (hay.includes('tròn xoay') || hay.includes('v = \\pi \\int')) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'solid_revolution',
      defaultCamera: '3d',
      params: [
        { key: 'b', label: 'Cận b', min: 1.5, max: 4, step: 0.2, defaultValue: 3.2 },
        { key: 'slices', label: 'Số đĩa tròn xoay', min: 6, max: 24, step: 2, defaultValue: 14 },
      ],
      preset: { b: 3.2, slices: 14 },
      sandboxHint: 'Xếp chồng các đĩa trụ mỏng π[f(x)]²dx để tạo thành khối tròn xoay 3D.',
    };
  }
  if (hay.includes('\\int') || nameLow.includes('nguyên hàm') || nameLow.includes('tích phân')) {
    if (hay.includes('\\frac{1}{x}') || hay.includes('1/x') || hay.includes('\\ln|x|')) {
      return makeIntegralLabSim(31, 2.4, 0.8, 3.3, 'Trực quan 3D: diện tích dưới 1/x bằng đúng độ tăng hàm nguyên hàm ln|x|.');
    }
    if (hay.includes('e^x') || hay.includes('a^x')) {
      return makeIntegralLabSim(32, 1.3, -0.6, 1.9, 'Trực quan 3D: nguyên hàm của hàm mũ eˣ chính là chính nó.');
    }
    if (hay.includes('\\cos^2') || hay.includes('\\tan')) {
      return makeIntegralLabSim(37, 0.9, 0.2, 1.1, 'Trực quan 3D: ∫ dx/cos²(x) = tan(x) + C.');
    }
    if (hay.includes('\\arctan') || hay.includes('x^2 + 1') || hay.includes('x^2 + a^2')) {
      return makeIntegralLabSim(35, 2.0, 0.3, 2.9, 'Trực quan 3D: ∫ dx/(x²+1) = arctan(x) + C.');
    }
    if (hay.includes('\\arcsin') || hay.includes('\\sqrt{1-x^2}') || hay.includes('\\sqrt{a^2-x^2}')) {
      return makeIntegralLabSim(36, 0.75, 0.2, 0.9, 'Trực quan 3D: ∫ dx/√(1-x²) = arcsin(x) + C.');
    }
    if (hay.includes('\\sin')) {
      return makeIntegralLabSim(33, 2.2, 0.4, 3.1, 'Trực quan 3D: ∫ sin(x)dx = -cos(x) + C.');
    }
    if (hay.includes('\\cos')) {
      return makeIntegralLabSim(34, 2.2, 0.4, 3.1, 'Trực quan 3D: ∫ cos(x)dx = sin(x) + C.');
    }
    return makeIntegralLabSim(30, 2.1, 0.4, 2.7, 'Trực quan 3D: tổng Riemann dưới f(x) = x² bằng đúng x³/3.');
  }
  if (
    nameLow.includes('đạo hàm') ||
    texLow.includes(")'") ||
    texLow.includes("f'(x)") ||
    texLow.includes("y'")
  ) {
    if (hay.includes('\\sqrt{x}')) {
      return makeDerivLabSim(21, 1.2, 0.2, 3.4, 'Đạo hàm (√x)\' = 1/(2√x) cùng tiếp tuyến tại x₀.');
    }
    if (hay.includes('\\frac{1}{x}') || hay.includes('1/x')) {
      return makeDerivLabSim(22, 1.1, 0.45, 3.4, 'Đạo hàm (1/x)\' = -1/x²: tiếp tuyến luôn có hệ số góc âm.');
    }
    if (hay.includes('\\arcsin') || hay.includes('\\arccos')) {
      return makeDerivLabSim(29, 0.4, -0.85, 0.85, 'Đạo hàm (arcsin x)\' = 1/√(1-x²) trong miền (-1, 1).');
    }
    if (hay.includes('\\arctan') || hay.includes('\\arccot')) {
      return makeDerivLabSim(28, 0.8, -3.0, 3.0, 'Đạo hàm (arctan x)\' = 1/(1+x²) có dạng chuông đối xứng.');
    }
    if (hay.includes('\\tan') || hay.includes('\\cot')) {
      return makeDerivLabSim(25, 0.5, -1.1, 1.1, 'Đạo hàm (tan x)\' = 1/cos²(x) luôn dương.');
    }
    if (hay.includes('\\sin')) {
      return makeDerivLabSim(23, 0.8, -3.1, 3.1, 'Đạo hàm (sin x)\' = cos(x): độ dốc tiếp tuyến sin(x) đúng bằng tung độ cos(x).');
    }
    if (hay.includes('\\cos')) {
      return makeDerivLabSim(24, 0.8, -3.1, 3.1, 'Đạo hàm (cos x)\' = -sin(x) cùng tiếp tuyến trực quan.');
    }
    if (hay.includes('e^x') || hay.includes('a^x')) {
      return makeDerivLabSim(26, 0.5, -2.0, 1.3, 'Đạo hàm (eˣ)\' = eˣ: đường hàm số và đạo hàm trùng khít nhau.');
    }
    if (hay.includes('\\ln') || hay.includes('\\log')) {
      return makeDerivLabSim(27, 1.0, 0.25, 3.4, 'Đạo hàm (ln x)\' = 1/x với tiếp tuyến tại x₀.');
    }
    return makeDerivLabSim(20, 1.1, -2.2, 2.2, 'Đạo hàm lũy thừa (x³)\' = 3x² cùng tiếp tuyến di động.');
  }

  // 4. Identities, Algebra, Probability, Matrices, Complex, Log
  if (hay.includes('(a+b)^2') || nameLow.includes('bình phương một tổng')) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'square_ab',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Cạnh a', min: 1, max: 5, step: 0.5, defaultValue: 3 },
        { key: 'b', label: 'Cạnh b', min: 1, max: 4, step: 0.5, defaultValue: 2 },
        { key: 'explode', label: 'Tách 4 mảnh', min: 0, max: 100, step: 5, defaultValue: 45, unit: '%' },
      ],
      preset: { a: 3, b: 2, explode: 45 },
      sandboxHint: 'Tách hình vuông cạnh (a+b) thành a² + 2ab + b² trong không gian 3D.',
    };
  }
  if (
    !nameLow.includes('finsler') &&
    !nameLow.includes('weitzenböck') &&
    (hay.includes('(a-b)^2') || nameLow.includes('bình phương một hiệu'))
  ) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'diff_square_ab',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Cạnh lớn a', min: 2, max: 6, step: 0.5, defaultValue: 4.5 },
        { key: 'b', label: 'Cạnh bớt b', min: 0.5, max: 3, step: 0.5, defaultValue: 1.5 },
        { key: 'explode', label: 'Tách mảnh', min: 0, max: 100, step: 5, defaultValue: 45, unit: '%' },
      ],
      preset: { a: 4.5, b: 1.5, explode: 45 },
      sandboxHint: 'Trực quan hóa (a - b)² = a² - 2ab + b² bằng cắt ghép diện tích 3D.',
    };
  }
  if (
    lesson.branch === 'algebra' &&
    (hay.includes('a^2 - b^2') || nameLow.includes('hiệu hai bình phương'))
  ) {
    return {
      sandboxKind: 'identity_3d',
      sandboxVariant: 'a2_minus_b2',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Cạnh a', min: 2, max: 6, step: 0.5, defaultValue: 4.5 },
        { key: 'b', label: 'Cạnh b', min: 1, max: 3.5, step: 0.5, defaultValue: 2 },
        { key: 'morph', label: 'Ghép thành HCN (a-b)(a+b)', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
      ],
      preset: { a: 4.5, b: 2, morph: 65 },
      sandboxHint: 'Kéo thanh Ghép để thấy phần a² - b² biến thành hình chữ nhật (a-b)(a+b).',
    };
  }
  if (hay.includes('(a+b)^3') || nameLow.includes('lập phương một tổng')) {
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
  if (
    lesson.branch === 'algebra' &&
    (hay.includes('a^3 - b^3') || hay.includes('a^3 + b^3') || (nameLow.includes('lập phương') && !nameLow.includes('hình lập phương')))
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
      sandboxHint: 'Tách phần a³ - b³ thành 3 khối hộp có chung chiều dày (a - b).',
    };
  }
  if (hay.includes('\\log') || hay.includes('\\ln(') || nameLow.includes('logarit')) {
    return makeIdentityLabSim(14, 1.5, 'Quy tắc logarit: ln(2x) ≡ ln(2) + ln(x) tịnh tiến đều theo trục tung.');
  }
  if (hay.includes('moivre') || hay.includes('e^{i') || nameLow.includes('số phức') || nameLow.includes('môđun')) {
    return {
      sandboxKind: 'function_3d',
      sandboxVariant: 'complex_spiral',
      defaultCamera: '3d',
      params: [
        { key: 'r', label: 'Môđun r', min: 0.8, max: 1.5, step: 0.1, defaultValue: 1.1 },
        { key: 'phiDeg', label: 'Argument φ', min: 15, max: 90, step: 5, defaultValue: 45, unit: '°' },
        { key: 'n', label: 'Số mũ n', min: 2, max: 8, step: 1, defaultValue: 5 },
      ],
      preset: { r: 1.1, phiDeg: 45, n: 5 },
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
      defaultCamera: '3d',
      params: [
        { key: 'mu', label: 'Trung bình μ', min: -1.5, max: 1.5, step: 0.25, defaultValue: 0 },
        { key: 'sigma', label: 'Độ lệch chuẩn σ', min: 0.5, max: 1.6, step: 0.1, defaultValue: 1 },
        { key: 'kSigma', label: 'Khoảng ±kσ', min: 1, max: 3, step: 1, defaultValue: 2 },
      ],
      preset: { mu: 0, sigma: 1, kSigma: 2 },
      sandboxHint: 'Đường cong hình chuông Gauss 3D với quy tắc 68% - 95% - 99.7%.',
    };
  }
  if (hay.includes('bayes') || nameLow.includes('xác suất có điều kiện') || nameLow.includes('xác suất toàn phần')) {
    return {
      sandboxKind: 'fraction_3d',
      sandboxVariant: 'bayes_blocks',
      defaultCamera: '3d',
      params: [
        { key: 'pA', label: 'P(A) (%)', min: 10, max: 90, step: 5, defaultValue: 40, unit: '%' },
        { key: 'pBA', label: 'P(B|A) (%)', min: 10, max: 95, step: 5, defaultValue: 80, unit: '%' },
      ],
      preset: { pA: 40, pBA: 80 },
      sandboxHint: 'Không gian mẫu 3D phân vùng xác suất có điều kiện và định lý Bayes.',
    };
  }
  if (hay.includes('bernoulli') || nameLow.includes('nhị thức') && nameLow.includes('xác suất')) {
    return {
      sandboxKind: 'blocks_3d',
      sandboxVariant: 'bernoulli_bars',
      defaultCamera: '3d',
      params: [
        { key: 'n', label: 'Số phép thử n', min: 4, max: 12, step: 1, defaultValue: 8 },
        { key: 'p', label: 'Xác suất p', min: 0.1, max: 0.9, step: 0.1, defaultValue: 0.5 },
      ],
      preset: { n: 8, p: 0.5 },
      sandboxHint: 'Biểu đồ cột 3D phân phối nhị thức Bernoulli P(X = k).',
    };
  }
  if (hay.includes('\\det') || nameLow.includes('ma trận') || nameLow.includes('định thức') || nameLow.includes('cramer')) {
    return {
      sandboxKind: 'vector_3d',
      sandboxVariant: 'matrix_det_3d',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'a₁₁', min: 0.5, max: 3, step: 0.25, defaultValue: 2 },
        { key: 'b', label: 'a₁₂', min: -1.5, max: 2, step: 0.25, defaultValue: 0.75 },
        { key: 'd', label: 'a₂₂', min: 0.5, max: 3, step: 0.25, defaultValue: 1.75 },
      ],
      preset: { a: 2, b: 0.75, d: 1.75 },
      sandboxHint: 'Định thức |det(A)| chính là hệ số phóng đại diện tích hình bình hành ảnh 3D.',
    };
  }

  // 5. Geometry (2D & 3D)
  if (nameLow.includes('quạt') || nameLow.includes('viên phân') || nameLow.includes('độ dài cung')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'sector_segment_3d',
      defaultCamera: '3d',
      params: [
        { key: 'r', label: 'Bán kính R', min: 1.2, max: 3, step: 0.2, defaultValue: 2.2 },
        { key: 'deg', label: 'Góc ở tâm α', min: 30, max: 170, step: 10, defaultValue: 110, unit: '°' },
      ],
      preset: { r: 2.2, deg: 110 },
      sandboxHint: 'Hình quạt tròn và hình viên phân 3D: S_vp = S_quạt - S_tam giác.',
    };
  }
  if (
    nameLow.includes('nội tiếp') &&
    !nameLow.includes('tứ diện') &&
    !nameLow.includes('đa diện') &&
    !nameLow.includes('mặt cầu') &&
    !nameLow.includes('chiều cao')
  ) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'inscribed_angle',
      defaultCamera: 'front',
      params: [
        { key: 'arcDeg', label: 'Số đo cung', min: 40, max: 160, step: 10, defaultValue: 100, unit: '°' },
        { key: 'vertexDeg', label: 'Vị trí đỉnh M', min: 160, max: 260, step: 10, defaultValue: 210, unit: '°' },
      ],
      preset: { arcDeg: 100, vertexDeg: 210 },
      sandboxHint: 'Góc nội tiếp luôn bằng nửa góc ở tâm cùng chắn một cung.',
    };
  }
  if (nameLow.includes('phương tích') || nameLow.includes('cát tuyến')) {
    return {
      sandboxKind: 'circle_3d',
      sandboxVariant: 'power_of_point',
      defaultCamera: 'front',
      params: [
        { key: 'dist', label: 'Khoảng cách PO', min: 2.5, max: 4.5, step: 0.2, defaultValue: 3.4 },
      ],
      preset: { dist: 3.4 },
      sandboxHint: 'Phương tích của điểm P với đường tròn: PA·PB = PT² = PO² - R².',
    };
  }
  if (
    nameLow.includes('hyperbol') &&
    !nameLow.includes('hyperbolic') &&
    !lesson.id.includes('inverse-prop')
  ) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'conic_sections_3d',
      defaultCamera: '3d',
      params: [
        { key: 'cutAngle', label: 'Góc cắt mặt phẳng', min: 0, max: 80, step: 2, defaultValue: 72, unit: '°' },
      ],
      preset: { cutAngle: 72 },
      sandboxHint: 'Mặt phẳng cắt cả hai tầng mặt nón đôi tạo thành thiết diện Hyperbol.',
    };
  }
  if (nameLow.includes('parabol') && (hay.includes('tiêu') || hay.includes('2px') || hay.includes('conic'))) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'conic_sections_3d',
      defaultCamera: '3d',
      params: [
        { key: 'cutAngle', label: 'Góc cắt mặt phẳng', min: 0, max: 80, step: 2, defaultValue: 45, unit: '°' },
      ],
      preset: { cutAngle: 45 },
      sandboxHint: 'Mặt phẳng song song đường sinh mặt nón tạo thành thiết diện Parabol.',
    };
  }
  if (nameLow.includes('elip')) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'conic_sections_3d',
      defaultCamera: '3d',
      params: [
        { key: 'cutAngle', label: 'Góc cắt mặt phẳng', min: 0, max: 80, step: 2, defaultValue: 22, unit: '°' },
      ],
      preset: { cutAngle: 22 },
      sandboxHint: 'Mặt phẳng cắt nghiêng qua một tầng mặt nón tạo thành thiết diện Elip.',
    };
  }
  if (nameLow.includes('chóp cụt') || nameLow.includes('nón cụt')) {
    return {
      sandboxKind: 'solid_3d',
      sandboxVariant: 'frustum_proof',
      defaultCamera: '3d',
      params: [
        { key: 'r1', label: 'Bán kính đáy lớn R', min: 1.5, max: 3, step: 0.25, defaultValue: 2.25 },
        { key: 'r2', label: 'Bán kính đáy nhỏ r', min: 0.4, max: 1.4, step: 0.2, defaultValue: 1 },
        { key: 'h', label: 'Chiều cao h', min: 1.2, max: 3.5, step: 0.2, defaultValue: 2.2 },
      ],
      preset: { r1: 2.25, r2: 1, h: 2.2 },
      sandboxHint: 'Khối cụt 3D tạo từ chóp/nón lớn trừ đi chóp/nón đỉnh đồng dạng.',
    };
  }
  if (nameLow.includes('tích có hướng') || hay.includes('[\\vec')) {
    return {
      sandboxKind: 'vector_3d',
      sandboxVariant: 'cross_3d',
      defaultCamera: '3d',
      params: [
        { key: 'ax', label: 'Vector u (độ dài)', min: 1, max: 3.5, step: 0.25, defaultValue: 2.5 },
        { key: 'angleDeg', label: 'Góc (u, v)', min: 20, max: 150, step: 5, defaultValue: 65, unit: '°' },
      ],
      preset: { ax: 2.5, angleDeg: 65 },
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
        { key: 'd', label: 'Khoảng cách d(I, P)', min: 0, max: 3, step: 0.25, defaultValue: 1.25 },
      ],
      preset: { r: 2.5, d: 1.25 },
      sandboxHint: 'Giao tuyến mặt cầu và mặt phẳng trong Oxyz: r² = R² - d².',
    };
  }
  if (nameLow.includes('pythagore') || hay.includes('a^2 + b^2 = c^2')) {
    return {
      sandboxKind: 'pythagoras_3d',
      sandboxVariant: 'squares_proof',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Cạnh góc vuông a', min: 1.5, max: 5, step: 0.5, defaultValue: 3 },
        { key: 'b', label: 'Cạnh góc vuông b', min: 1.5, max: 5, step: 0.5, defaultValue: 4 },
      ],
      preset: { a: 3, b: 4 },
      sandboxHint: 'Tổng diện tích hai hình vuông dựng trên cạnh góc vuông bằng hình vuông cạnh huyền.',
    };
  }
  if (nameLow.includes('hình thang')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'trapezoid_proof',
      defaultCamera: '3d',
      params: [
        { key: 'a', label: 'Đáy lớn a', min: 3, max: 7, step: 0.5, defaultValue: 5.5 },
        { key: 'b', label: 'Đáy nhỏ b', min: 1.5, max: 4.5, step: 0.5, defaultValue: 2.5 },
        { key: 'h', label: 'Chiều cao h', min: 1.5, max: 4.5, step: 0.5, defaultValue: 3 },
        { key: 'fold', label: 'Xoay ghép đôi 180°', min: 0, max: 100, step: 5, defaultValue: 65, unit: '%' },
      ],
      preset: { a: 5.5, b: 2.5, h: 3, fold: 65 },
      sandboxHint: 'Nhân đôi hình thang và xoay 180° ghép thành hình bình hành đáy (a + b).',
    };
  }
  if (nameLow.includes('hình thoi')) {
    return {
      sandboxKind: 'polygon_3d',
      sandboxVariant: 'rhombus_proof',
      defaultCamera: '3d',
      params: [
        { key: 'd1', label: 'Đường chéo d₁', min: 2, max: 6, step: 0.5, defaultValue: 5 },
        { key: 'd2', label: 'Đường chéo d₂', min: 2, max: 5, step: 0.5, defaultValue: 3.5 },
      ],
      preset: { d1: 5, d2: 3.5 },
      sandboxHint: 'Cắt ghép 4 tam giác vuông của hình thoi tạo thành hình chữ nhật diện tích d₁·d₂/2.',
    };
  }

  // 6. Universal fallback: always drives the lesson's own 3D engine with a distinct preset
  return buildLessonFallbackSim(lesson, entry, entryIndex);
}
