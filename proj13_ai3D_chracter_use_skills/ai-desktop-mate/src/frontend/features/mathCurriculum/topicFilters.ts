/**
 * Cross-grade Shape & Topic/Method Filter Registry for Master Math 3D.
 * Groups all 98 lessons by geometric figure or mathematical method across Grades 1 - 12.
 * Strictly zero emojis.
 */

import type { MathLessonItem, MathTopicId } from './types';

export interface MathTopicFilterSpec {
  id: MathTopicId;
  label: string;
  group: 'mode' | 'shape' | 'method';
}

export const MATH_TOPIC_FILTERS: MathTopicFilterSpec[] = [
  { id: 'all', label: 'Theo Lớp (1-12)', group: 'mode' },
  { id: 'investigation', label: 'Chuyên đề nhiều bài toán', group: 'method' },
  { id: 'relations', label: 'Công thức thuận và đảo', group: 'method' },
  { id: 'school_basics', label: 'Củng cố kiến thức nền', group: 'method' },
  { id: 'triangle', label: 'Hình Tam Giác', group: 'shape' },
  { id: 'circle', label: 'Hình Tròn', group: 'shape' },
  { id: 'rectangle', label: 'Hình Chữ Nhật', group: 'shape' },
  { id: 'square', label: 'Hình Vuông', group: 'shape' },
  { id: 'circle_angles', label: 'Góc Hình Tròn', group: 'shape' },
  { id: 'space_3d', label: 'Toán Không Gian', group: 'shape' },
  { id: 'identities', label: 'Hằng Đẳng Thức', group: 'method' },
  { id: 'equations', label: 'PT Bậc 1, 2, 3', group: 'method' },
  { id: 'trigonometry', label: 'Lượng Giác', group: 'method' },
  { id: 'exp_log', label: 'Mũ · Logarit · Số Phức', group: 'method' },
  { id: 'calculus', label: 'Tích Phân · Vi Phân · Đạo Hàm', group: 'method' },
  { id: 'probability', label: 'Xác Suất', group: 'method' },
  { id: 'number_theory', label: 'Số Học & Đồng Dư', group: 'method' },
  { id: 'inequalities', label: 'Bất Đẳng Thức', group: 'method' },
  { id: 'olympiad_imo', label: 'Olympic Quốc Tế (IMO)', group: 'method' },
];

export const LESSON_TOPIC_MAP: Record<string, MathTopicId[]> = {
  // HÌNH HỌC PHẲNG: TAM GIÁC
  'g1-geo-shapes': ['triangle', 'rectangle', 'square'],
  'g5-geo-triangle-area': ['triangle'],
  'g6-geo-hexagon': ['triangle'],
  'g7-geo-tri-angles': ['triangle'],
  'g7-geo-tri-ineq': ['triangle'],
  'g7-geo-euler-line': ['triangle'],
  'g8-geo-pythagoras': ['triangle', 'square'],
  'g8-geo-thales': ['triangle'],
  'g10-geo-stewart-median': ['triangle'],
  'g10-geo-ceva-menelaus': ['triangle'],
  'g10-geo-menelaus': ['triangle'],
  'g9-geo-triangle-centers-complete': ['triangle'],
  'g10-trig-triangle-olympiad': ['triangle', 'trigonometry'],

  // LƯỢNG GIÁC XUYÊN LỚP 9 -> 11 & IMO
  'g9-geo-trig-right': ['triangle', 'trigonometry'],
  'g10-geo-heron-cosine': ['triangle', 'trigonometry'],
  'g11-alg-trig-circle': ['circle', 'circle_angles', 'trigonometry'],
  'g11-alg-trig-add': ['circle_angles', 'identities', 'trigonometry'],
  'g11-trig-identities-basic': ['trigonometry', 'circle_angles'],
  'g11-trig-related-arcs': ['trigonometry', 'circle_angles'],
  'g11-trig-sum-diff': ['trigonometry'],
  'g11-trig-double-triple': ['trigonometry', 'identities'],
  'g11-trig-power-reduce': ['trigonometry', 'identities'],
  'g11-trig-prod-sum': ['trigonometry', 'identities'],
  'g11-trig-equations': ['trigonometry', 'equations'],

  // HÌNH TRÒN, GÓC HÌNH TRÒN & CONIC
  'g5-geo-circle': ['circle', 'rectangle'],
  'g9-geo-inscribed': ['circle', 'circle_angles'],
  'g9-geo-tangent-chord-angle': ['circle', 'circle_angles'],
  'g9-geo-power-point': ['circle', 'circle_angles'],
  'g9-geo-ptolemy': ['circle', 'circle_angles'],
  'g9-geo-circle-complete': ['circle', 'circle_angles'],
  'g10-geo-oxy-conics-complete': ['circle'],
  'g10-geo-ellipse': ['circle'],
  'g9-geo-cone-cyl': ['circle', 'space_3d'],

  // HÌNH CHỮ NHẬT, HÌNH VUÔNG & TỨ GIÁC
  'g3-geo-rect': ['rectangle', 'square'],
  'g4-geo-parallelogram-rhombus': ['rectangle'],
  'g8-geo-quadrilaterals-complete': ['rectangle', 'square'],
  'g5-geo-box-3d': ['rectangle', 'square', 'space_3d'],
  'g6-alg-euclid-gcd': ['square'],
  'g8-alg-sq-id': ['square', 'identities'],
  'g8-alg-diff-sq': ['square', 'identities'],
  'g8-alg-sq-diff': ['rectangle', 'square', 'identities'],

  // MŨ, LOGARIT & SỐ PHỨC
  'g6-alg-powers': ['exp_log'],
  'g11-alg-exp-log': ['exp_log'],
  'g12-alg-de-moivre': ['exp_log'],

  // HẰNG ĐẲNG THỨC
  'g8-alg-cube-id': ['identities'],
  'g8-alg-cube-diff-id': ['identities'],
  'g8-alg-sum-diff-cubes': ['identities'],
  'g10-alg-binomial': ['identities'],
  'g12-alg-cauchy-integral': ['rectangle', 'identities'],

  // PHƯƠNG TRÌNH BẬC 1, 2, 3
  'g3-alg-find-x': ['equations'],
  'g8-alg-linear-fn': ['equations'],
  'g9-alg-cramer': ['equations'],
  'g9-alg-quadratic': ['equations'],
  'g10-alg-quad-sign': ['equations'],
  'g10-alg-cubic-eq': ['equations'],

  // ĐẠO HÀM - VI PHÂN - TÍCH PHÂN
  'g11-alg-squeeze-sinx': ['calculus'],
  'g11-alg-derivative': ['calculus'],
  'g11-alg-differential': ['calculus'],
  'g11-calc-limits-table': ['calculus', 'exp_log'],
  'g11-calc-derivative-rules': ['calculus', 'exp_log'],
  'g12-calc-extrema-asymptote': ['calculus', 'equations'],
  'g12-alg-cubic-integral': ['calculus'],
  'g12-alg-ftc-newton-leibniz': ['calculus'],
  'g12-calc-antiderivative-table': ['calculus', 'exp_log'],
  'g12-calc-integration-methods': ['calculus'],
  'g12-calc-area-volume-arc': ['calculus', 'space_3d'],
  'g12-alg-revolution': ['calculus', 'space_3d'],

  // XÁC SUẤT & TỔ HỢP ĐẾM
  'g6-alg-venn-inc-exc': ['probability'],
  'g10-alg-comb': ['probability'],
  'g10-alg-stars-bars': ['probability'],
  'g10-alg-classical-prob': ['probability'],
  'g11-alg-bernoulli-prob': ['probability'],
  'g11-alg-catalan': ['probability'],
  'g12-alg-bayes': ['probability'],

  // TOÁN KHÔNG GIAN (3D & Oxyz)
  'g8-geo-pyramid': ['space_3d'],
  'g11-geo-pyramid-angle': ['space_3d'],
  'g11-geo-simson-ratio': ['space_3d'],
  'g11-geo-euler-poly': ['space_3d'],
  'g11-geo-solids-complete': ['space_3d'],
  'g12-geo-cross-product': ['space_3d'],
  'g12-geo-oxyz-complete': ['space_3d'],
  'g12-geo-point-plane': ['space_3d'],
  'g12-geo-sphere-plane': ['circle', 'space_3d'],
  'g12-geo-skew-lines': ['space_3d'],

  // CHUYÊN ĐỀ MỞ RỘNG (QUY HOẠCH, HORNER, BIẾN HÌNH, GAUSS, MA TRẬN, PT VI PHÂN)
  'g10-alg-linear-prog': ['equations'],
  'g10-alg-horner-bezout': ['equations'],
  'g11-geo-transformations': ['square', 'rectangle'],
  'g12-alg-normal-dist': ['probability', 'calculus'],
  'g12-alg-matrix-det': ['square', 'equations'],
  'g12-alg-diff-eq': ['calculus', 'exp_log'],

  // OLYMPIC QUỐC TẾ (IMO / EGMO / VMO / USAMO)
  'imo-geo-inversion': ['circle', 'circle_angles', 'olympiad_imo'],
  'imo-geo-nine-point-feuerbach': ['triangle', 'circle', 'olympiad_imo'],
  'imo-geo-radical-axis-center': ['circle', 'circle_angles', 'olympiad_imo'],
  'imo-geo-simson-miquel': ['triangle', 'circle', 'circle_angles', 'olympiad_imo'],
  'imo-geo-harmonic-pole-polar': ['circle', 'circle_angles', 'olympiad_imo'],
  'imo-geo-symmedian-isogonal': ['triangle', 'circle', 'olympiad_imo'],
  'imo-alg-holder-minkowski-muirhead': ['identities', 'olympiad_imo'],
  'imo-alg-schur-sos-pqr': ['identities', 'olympiad_imo'],
  'imo-alg-polynomials-roots-unity': ['equations', 'exp_log', 'olympiad_imo'],
  'imo-alg-functional-equations': ['equations', 'olympiad_imo'],
  'imo-nt-lte-orders': ['olympiad_imo'],
  'imo-nt-crt-euler-wilson': ['olympiad_imo'],
  'imo-nt-quadratic-reciprocity': ['olympiad_imo'],
  'imo-nt-pell-vieta-jumping': ['equations', 'olympiad_imo'],
  'imo-comb-graph-ramsey-turan': ['probability', 'olympiad_imo'],
  'imo-comb-generating-invariants': ['probability', 'identities', 'olympiad_imo'],
  'imo-geo-spiral-similarity': ['triangle', 'circle', 'olympiad_imo'],
  'imo-geo-complex-barycentric': ['triangle', 'circle', 'exp_log', 'olympiad_imo'],
  'imo-nt-hensel-lifting': ['equations', 'olympiad_imo'],
  'imo-comb-probabilistic-method': ['probability', 'olympiad_imo'],
  'imo-comb-game-theory-nim': ['probability', 'olympiad_imo'],
  'imo-alg-sequences-recurrence': ['equations', 'calculus', 'olympiad_imo'],
  'imo-alg-abel-fuchs-weighted': ['identities', 'trigonometry', 'olympiad_imo'],
  'imo-geo-mixtilinear-curvilinear': ['triangle', 'circle', 'olympiad_imo'],
  'imo-geo-projective-cross-ratio': ['circle', 'circle_angles', 'olympiad_imo'],
  'imo-geo-3d-solid-olympiad': ['space_3d', 'olympiad_imo'],
  'imo-nt-arithmetic-functions-dirichlet': ['olympiad_imo'],
  'imo-nt-gaussian-integers': ['exp_log', 'equations', 'olympiad_imo'],
  'imo-comb-extremal-double-counting': ['probability', 'olympiad_imo'],
  'imo-comb-geometry-helly-pick': ['triangle', 'square', 'olympiad_imo'],
  'imo-comb-polynomial-nullstellensatz': ['equations', 'probability', 'olympiad_imo'],

  // SỐ HỌC & ĐỒNG DƯ XUYÊN 12 LỚP (HOÀN THIỆN 100% ĐỘ PHỦ BỘ LỌC)
  'g1-alg-add-sub': ['number_theory'],
  'g1-alg-pattern': ['number_theory'],
  'g2-alg-mul-div': ['number_theory'],
  'g2-alg-planting': ['number_theory'],
  'g3-alg-div-rem': ['number_theory'],
  'g3-alg-gauss': ['number_theory'],
  'g4-alg-fractions': ['number_theory'],
  'g4-alg-average': ['number_theory'],
  'g4-alg-sum-diff': ['number_theory', 'equations'],
  'g4-alg-sum-ratio': ['number_theory', 'equations'],
  'g4-alg-diff-ratio': ['number_theory', 'equations'],
  'g4-alg-dirichlet': ['number_theory', 'probability', 'olympiad_imo'],
  'g5-alg-percent': ['number_theory'],
  'g6-alg-prime-divisors': ['number_theory'],
  'g6-alg-fermat-mod': ['number_theory', 'olympiad_imo'],
  'g10-alg-euler-totient': ['number_theory', 'olympiad_imo'],
  'g10-alg-crt': ['number_theory', 'olympiad_imo'],
  'g11-alg-progression': ['number_theory', 'equations'],
  'g11-alg-wilson-lte': ['number_theory', 'olympiad_imo'],

  // BẤT ĐẲNG THỨC XUYÊN 12 LỚP
  'g9-alg-amgm': ['inequalities'],
  'g9-alg-cauchy-schwarz': ['inequalities', 'olympiad_imo'],
  'g9-alg-engel-titu': ['inequalities', 'olympiad_imo'],
  'g10-alg-schur': ['inequalities', 'identities', 'olympiad_imo'],
  'g11-alg-jensen': ['inequalities', 'calculus', 'olympiad_imo'],

  // CÁC BÀI CHUYỂN ĐỘNG, TỈ LỆ & TỨ GIÁC PHẲNG CÒN LẠI
  'g2-geo-polyline': ['rectangle'],
  'g4-geo-rhombus': ['rectangle'],
  'g5-geo-trapezoid-proof': ['rectangle'],
  'g6-geo-trapezoid': ['rectangle'],
  'g5-alg-svt': ['equations'],
  'g5-alg-meet': ['equations'],
  'g5-alg-chase': ['equations'],
  'g7-alg-direct-prop': ['equations'],
  'g7-alg-inverse-prop': ['equations'],
  'g10-geo-dot-product': ['triangle', 'trigonometry'],

  // KỸ THUẬT CHUYỂN ĐỔI & LIÊN HOÀN CÔNG THỨC GIẢI TOÁN PHỨC TẠP
  'trans-trig-substitution': ['trigonometry', 'equations', 'calculus', 'olympiad_imo'],
  'trans-algebra-ineq-chaining': ['inequalities', 'identities', 'olympiad_imo'],
  'trans-calculus-integral-tricks': ['calculus', 'olympiad_imo'],
  'trans-geometry-dual-inversion': ['circle', 'circle_angles', 'olympiad_imo'],
  'trans-nt-lifting-reduction': ['number_theory', 'olympiad_imo'],
  'trans-comb-bijection-algebra': ['probability', 'equations', 'olympiad_imo'],

  // CHUYÊN ĐỀ CỐT LÕI BỔ SUNG (SỐ NGUYÊN, SONG SONG, PHÂN THỨC, CĂN THỨC, LOGIC, THỐNG KÊ, MẶT CẦU, CHUỖI)
  'g6-alg-integers-abs': ['number_theory', 'inequalities', 'equations'],
  'g7-geo-congruent-parallel': ['triangle'],
  'g8-alg-rational-expr': ['equations', 'identities', 'inequalities'],
  'g9-alg-radicals-complete': ['identities', 'equations', 'inequalities'],
  'g10-alg-sets-logic': ['probability', 'number_theory'],
  'g10-alg-statistics-descriptive': ['probability'],
  'g11-geo-circumscribed-spheres': ['space_3d', 'circle'],
  'g12-alg-hyperbolic-series': ['calculus', 'exp_log', 'olympiad_imo'],

  // CHUYÊN ĐỀ THPT QG, STEM/AI & CHỨNG MINH HÌNH HỌC TRỰC QUAN MỚI
  'g11-alg-sum-powers-visual': ['identities', 'number_theory', 'space_3d'],
  'g12-geo-sphere-cavalieri': ['space_3d', 'circle'],
  'g12-calc-function-graphs-complete': ['calculus', 'equations'],
  'g12-alg-exp-log-advanced': ['exp_log', 'equations', 'inequalities'],
  'g11-geo-space-dist-classic': ['space_3d', 'triangle'],
  'stem-linalg-eigen-svd': ['equations', 'olympiad_imo'],
  'stem-calc-multivar-grad': ['calculus', 'inequalities', 'olympiad_imo'],
  'stem-prob-info-theory': ['probability', 'exp_log', 'olympiad_imo'],
  'imo-nt-fibonacci-fermat': ['number_theory', 'olympiad_imo'],
};

export function lessonMatchesTopic(lesson: MathLessonItem, topic: MathTopicId): boolean {
  if (topic === 'all') return true;
  if (topic === 'olympiad_imo' && lesson.difficulty === 'olympiad') return true;
  if (
    topic === 'number_theory' &&
    (lesson.id.startsWith('imo-nt-') || lesson.id === 'g6-alg-euclid-gcd' || lesson.id === 'g6-alg-powers')
  ) {
    return true;
  }
  if (
    topic === 'inequalities' &&
    (lesson.id === 'g7-geo-tri-ineq' ||
      lesson.id === 'g12-alg-cauchy-integral' ||
      lesson.id === 'imo-alg-holder-minkowski-muirhead' ||
      lesson.id === 'imo-alg-schur-sos-pqr' ||
      lesson.id === 'imo-alg-abel-fuchs-weighted')
  ) {
    return true;
  }
  if (lesson.topics && lesson.topics.includes(topic)) return true;
  const mapped = LESSON_TOPIC_MAP[lesson.id];
  return Array.isArray(mapped) ? mapped.includes(topic) : false;
}

export function getTopicFilterLabel(topic: MathTopicId): string {
  return MATH_TOPIC_FILTERS.find((item) => item.id === topic)?.label || 'Theo Lớp (1-12)';
}
