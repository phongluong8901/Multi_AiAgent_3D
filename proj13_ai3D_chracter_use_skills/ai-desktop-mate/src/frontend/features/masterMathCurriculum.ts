/**
 * Master Math 12-Year & International Olympiad Curriculum Barrel.
 * Exports unified types, 12-grade blueprints, and all 86+ lessons across Grades 1 - 12.
 * Strictly zero emojis.
 */

export * from './mathCurriculum/types';
export {
  MATH_TOPIC_FILTERS,
  getTopicFilterLabel,
  lessonMatchesTopic,
  type MathTopicFilterSpec,
} from './mathCurriculum/topicFilters';
export {
  getLessonFormulaSheet,
  getLessonFormulaCount,
  getTotalFormulaCount,
} from './mathCurriculum/formulaCompendium';
export {
  resolveSubFormulaSim,
  type ResolvedFormulaSim,
} from './mathCurriculum/formulaSimResolver';
export {
  resolveSubFormulaProof,
  type ResolvedFormulaProof,
} from './mathCurriculum/formulaProofResolver';
export { resolveLessonPitfalls } from './mathCurriculum/lessonPitfalls';
export {
  IMO_ROADMAP_STAGES,
  IMO_SELF_STUDY_CYCLE,
  MATH_ROADMAP_TRACKS,
  getAllImoMilestoneIds,
  getRoadmapTrackMilestoneIds,
  type ImoRoadmapStage,
  type ImoStudyCycleStep,
  type MathRoadmapTrackId,
  type MathRoadmapTrackSpec,
} from './mathCurriculum/imoRoadmap';
export {
  OLYMPIAD_PROBLEM_BANK,
  PROBLEM_CATEGORY_LABELS,
  PROBLEM_LEVEL_LABELS,
  type MathExamProblem,
  type MathProblemCategory,
  type MathProblemLevel,
  type MathProblemAnswerType,
  type MathRubricStep,
} from './mathCurriculum/olympiadProblemBank';
import type { MathGradeBlueprint, MathLessonItem } from './mathCurriculum/types';
import { PRIMARY_LESSONS } from './mathCurriculum/primaryLessons';
import { MIDDLE_LESSONS } from './mathCurriculum/middleLessons';
import { HIGH_LESSONS } from './mathCurriculum/highLessons';
import { TRIGONOMETRY_LESSONS } from './mathCurriculum/trigonometryLessons';
import { CALCULUS_LESSONS } from './mathCurriculum/calculusLessons';
import { ADVANCED_GEOMETRY_LESSONS } from './mathCurriculum/advancedGeometryLessons';
import { EXTENDED_TOPICS_LESSONS } from './mathCurriculum/extendedTopicsLessons';
import { OLYMPIAD_LESSONS } from './mathCurriculum/olympiadLessons';
import { TRANSFORMATION_MASTERY_LESSONS } from './mathCurriculum/transformationMasteryLessons';
import { ESSENTIAL_MISSING_LESSONS } from './mathCurriculum/essentialMissingLessons';
import { ADVANCED_STEM_AND_EXAM_LESSONS } from './mathCurriculum/advancedStemAndExamLessons';

export const GRADE_BLUEPRINTS: MathGradeBlueprint[] = [
  {
    grade: 1,
    tier: 'primary',
    levelLabel: 'Tiểu học',
    algebraRoadmap: ['Số tự nhiên 0-100', 'Cộng trừ qua mốc 10', 'Dãy số tăng đều cơ bản'],
    geometryRoadmap: ['Tam giác, Vuông, Chữ nhật, Tròn', 'Đếm đỉnh và cạnh'],
    olympiadHighlights: ['Quy luật hình & dãy số Kangaroo Lớp 1'],
  },
  {
    grade: 2,
    tier: 'primary',
    levelLabel: 'Tiểu học',
    algebraRoadmap: ['Cộng trừ có nhớ phạm vi 1000', 'Bảng nhân & chia', 'Bài toán trồng cây'],
    geometryRoadmap: ['Đoạn thẳng, Đường gấp khúc', 'Khối trụ & Khối cầu'],
    olympiadHighlights: ['Bài toán khoảng cách & trồng cây hai đầu'],
  },
  {
    grade: 3,
    tier: 'primary',
    levelLabel: 'Tiểu học',
    algebraRoadmap: ['Tìm thành phần chưa biết x', 'Phép chia có dư', 'Tổng dãy số Gauss'],
    geometryRoadmap: ['Góc vuông, Đường tròn', 'Chu vi & Diện tích HCN, Hình vuông'],
    olympiadHighlights: ['Chứng minh công thức Gauss bằng cầu thang đôi'],
  },
  {
    grade: 4,
    tier: 'primary',
    levelLabel: 'Tiểu học',
    algebraRoadmap: ['Phân số: Quy đồng & Cộng', 'Trung bình cộng', 'Tổng-Hiệu, Tổng-Tỉ, Hiệu-Tỉ'],
    geometryRoadmap: ['Hình bình hành cắt ghép', 'Hình thoi cắt ghép 2 đường chéo'],
    olympiadHighlights: ['Nguyên lý Dirichlet (Chuồng bồ câu) & Chứng minh phản chứng'],
  },
  {
    grade: 5,
    tier: 'primary',
    levelLabel: 'Tiểu học',
    algebraRoadmap: ['Tỉ số phần trăm lưới 100', 'Chuyển động đều, Ngược chiều, Cùng chiều'],
    geometryRoadmap: ['Tam giác, Hình thang nhân đôi', 'Archimedes C = 2πr & S = πr²', 'Thể tích Hộp 3D'],
    olympiadHighlights: ['Chứng minh diện tích hình tròn bằng cắt múi Archimedes'],
  },
  {
    grade: 6,
    tier: 'middle',
    levelLabel: 'THCS',
    algebraRoadmap: ['Lũy thừa & Đếm số ước', 'ƯCLN, BCNN & Lát vuông Euclid', 'Nguyên lý Bù trừ Venn'],
    geometryRoadmap: ['Hình thang cân & Đường trung bình', 'Lục giác đều 6 tam giác đều'],
    olympiadHighlights: ['Đồng dư thức & Định lý nhỏ Fermat (mod p)'],
  },
  {
    grade: 7,
    tier: 'middle',
    levelLabel: 'THCS',
    algebraRoadmap: ['Tỉ lệ thuận y = kx', 'Tỉ lệ nghịch Hyperbol xy = a'],
    geometryRoadmap: ['Xé ghép 3 góc tam giác 180°', 'Bất đẳng thức tam giác', 'Đường thẳng Euler O-G-H'],
    olympiadHighlights: ['Chứng minh O, G, H thẳng hàng bằng Phép vị tự'],
  },
  {
    grade: 8,
    tier: 'middle',
    levelLabel: 'THCS',
    algebraRoadmap: ['Trọn bộ 7 Hằng đẳng thức đáng nhớ (2D & 3D)', 'Hàm số bậc nhất y = ax + b'],
    geometryRoadmap: ['Pythagore 3 mô hình CM', 'Thales & Đồng dạng', 'Tách Lập phương thành 3 Hình chóp'],
    olympiadHighlights: ['Tách bung 8 khối (a+b)³ & 3 khối (a³-b³) trong không gian 3D'],
  },
  {
    grade: 9,
    tier: 'middle',
    levelLabel: 'THCS',
    algebraRoadmap: ['Hệ phương trình Cramer', 'Phương trình bậc hai, Delta & Viète', 'BĐT AM-GM'],
    geometryRoadmap: ['Hệ thức lượng & Lượng giác', 'Góc nội tiếp', 'Trụ & Nón 1/3'],
    olympiadHighlights: ['Cauchy-Schwarz R³, Engel/Titu, Phương tích & Định lý Ptolemy'],
  },
  {
    grade: 10,
    tier: 'high',
    levelLabel: 'THPT',
    algebraRoadmap: ['Dấu tam thức bậc hai', 'Tổ hợp & Nhị thức Newton'],
    geometryRoadmap: ['Cosin, Sin & Heron', 'Stewart & Trung tuyến', 'Tích vô hướng', 'Elip'],
    olympiadHighlights: ['Stars & Bars, Định lý Euler φ(n), CRT, Schur bậc 3, Ceva & Menelaus'],
  },
  {
    grade: 11,
    tier: 'high',
    levelLabel: 'THPT',
    algebraRoadmap: ['Đường tròn lượng giác & Cộng góc', 'Giới hạn Kẹp sin(x)/x = 1', 'Mũ-Logarit', 'Đạo hàm cát tuyến'],
    geometryRoadmap: ['Góc trong chóp 3D', 'Tỉ số thể tích Simson'],
    olympiadHighlights: ['BĐT Jensen, Định lý Wilson & LTE, Số Catalan, Euler đa diện V - E + F = 2'],
  },
  {
    grade: 12,
    tier: 'high',
    levelLabel: 'THPT',
    algebraRoadmap: ['Tích phân Riemann', 'Vật thể tròn xoay Lathe 3D', 'Xác suất Bayes'],
    geometryRoadmap: ['Tích có hướng Oxyz', 'Khoảng cách Điểm-Mặt phẳng', 'Mặt cầu cắt Mặt phẳng'],
    olympiadHighlights: ['Số phức De Moivre 3D, AM-GM 3 biến đẳng tích & Khoảng cách 2 đường chéo nhau'],
  },
];

export const MASTER_MATH_LESSONS: MathLessonItem[] = [
  ...PRIMARY_LESSONS,
  ...MIDDLE_LESSONS,
  ...HIGH_LESSONS,
  ...TRIGONOMETRY_LESSONS,
  ...CALCULUS_LESSONS,
  ...ADVANCED_GEOMETRY_LESSONS,
  ...EXTENDED_TOPICS_LESSONS,
  ...OLYMPIAD_LESSONS,
  ...TRANSFORMATION_MASTERY_LESSONS,
  ...ESSENTIAL_MISSING_LESSONS,
  ...ADVANCED_STEM_AND_EXAM_LESSONS,
].sort((a, b) => a.grade - b.grade);
