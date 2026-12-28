/**
 * Master Math 12-Year, 2025 National Exam, Olympiad & STEM AI Curriculum Barrel.
 * Exports unified types, 12-grade blueprints, and application lessons across Grades 1 - 12.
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
import { applied } from './mathCurriculum/appliedLessons';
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
import {focusSpec} from './mathCurriculum/sceneKit';
import {early} from './mathCurriculum/school/early';
import {investigations} from './mathCurriculum/school/investigations';
import {relationLessons} from './mathCurriculum/school/relations';
import {upperPrimary} from './mathCurriculum/school/upperPrimary';
import {middle} from './mathCurriculum/school/middle';
import {high} from './mathCurriculum/school/high';
import {contestLessons} from './mathCurriculum/contestLessons';
import { curriculumAdditions } from './mathCurriculum/curriculumAdditions';
import { COMPLETE_FOUNDATION_EXPANSION_LESSONS } from './mathCurriculum/completeFoundationExpansion';
import { COMPLETE_HIGH_AND_STEM_EXPANSION_LESSONS } from './mathCurriculum/completeHighAndStemExpansion';

export const GRADE_BLUEPRINTS: MathGradeBlueprint[] = [
  {
    grade: 1,
    tier: 'primary',
    levelLabel: 'Tiểu học',
    algebraRoadmap: ['Tia số, So sánh < > = & Chục – Đơn vị', 'Số tự nhiên 0-100 & Cộng trừ qua mốc 10', 'Dãy số tăng đều cơ bản'],
    geometryRoadmap: ['Tam giác, Vuông, Chữ nhật, Tròn', 'Khối lập phương & Khối hộp chữ nhật 3D', 'Đếm đỉnh và cạnh'],
    olympiadHighlights: ['Quy luật hình & dãy số Kangaroo Lớp 1'],
  },
  {
    grade: 2,
    tier: 'primary',
    levelLabel: 'Tiểu học',
    algebraRoadmap: ['Cộng trừ có nhớ phạm vi 1000', 'Bảng nhân & chia', 'Xem đồng hồ, Lịch & Đổi đơn vị đo', 'Bài toán trồng cây'],
    geometryRoadmap: ['Đoạn thẳng, Đường gấp khúc', 'Khối trụ & Khối cầu'],
    olympiadHighlights: ['Bài toán khoảng cách & trồng cây hai đầu'],
  },
  {
    grade: 3,
    tier: 'primary',
    levelLabel: 'Tiểu học',
    algebraRoadmap: ['Tìm thành phần chưa biết x', 'Phép chia có dư', 'Bài toán Rút về đơn vị & Thứ tự phép tính', 'Tổng dãy số Gauss'],
    geometryRoadmap: ['Góc vuông, Đường tròn', 'Chu vi & Diện tích HCN, Hình vuông'],
    olympiadHighlights: ['Chứng minh công thức Gauss bằng cầu thang đôi'],
  },
  {
    grade: 4,
    tier: 'primary',
    levelLabel: 'Tiểu học',
    algebraRoadmap: ['Phân số: Quy đồng & Cộng', 'Trung bình cộng', 'Tổng-Hiệu, Tổng-Tỉ, Hiệu-Tỉ'],
    geometryRoadmap: ['Hình bình hành cắt ghép', 'Hình thoi cắt ghép 2 đường chéo', 'Bảng đổi đơn vị Diện tích & Thể tích'],
    olympiadHighlights: ['Nguyên lý Dirichlet (Chuồng bồ câu) & Chứng minh phản chứng'],
  },
  {
    grade: 5,
    tier: 'primary',
    levelLabel: 'Tiểu học',
    algebraRoadmap: ['Số thập phân toàn tập & 4 phép tính', 'Tỉ số phần trăm, Tỉ lệ bản đồ', 'Chuyển động đều, Ngược chiều, Cùng chiều'],
    geometryRoadmap: ['Tam giác, Hình thang nhân đôi', 'Archimedes C = 2πr & S = πr²', 'Thể tích Hộp 3D'],
    olympiadHighlights: ['Công việc chung, Giả thiết tạm (Gà – Chó) & Cắt múi tròn Archimedes'],
  },
  {
    grade: 6,
    tier: 'middle',
    levelLabel: 'THCS',
    algebraRoadmap: ['Số nguyên âm & Phân số âm', 'Lũy thừa & Đếm số ước', 'ƯCLN, BCNN & Lát vuông Euclid', 'Nguyên lý Bù trừ Venn'],
    geometryRoadmap: ['Trục đối xứng, Tâm đối xứng & Tia phân giác', 'Hình thang cân & Đường trung bình', 'Lục giác đều 6 tam giác đều'],
    olympiadHighlights: ['Đồng dư thức & Định lý nhỏ Fermat (mod p)'],
  },
  {
    grade: 7,
    tier: 'middle',
    levelLabel: 'THCS',
    algebraRoadmap: ['Số vô tỉ, Căn bậc hai & Số thực R', 'Đa thức 1 biến & Nghiệm', 'Tỉ lệ thuận, Nghịch & Biểu đồ quạt – Xác suất thực nghiệm'],
    geometryRoadmap: ['Xé ghép 3 góc 180° & Tam giác cân, đều, vuông', 'Lăng trụ đứng tam giác & tứ giác 3D', 'Đường thẳng Euler O-G-H'],
    olympiadHighlights: ['Chứng minh O, G, H thẳng hàng bằng Phép vị tự'],
  },
  {
    grade: 8,
    tier: 'middle',
    levelLabel: 'THCS',
    algebraRoadmap: ['Trọn bộ 7 Hằng đẳng thức & 7 kỹ thuật Phân tích đa thức thành nhân tử', 'Giải bài toán bằng lập phương trình', 'Hàm số bậc nhất y = ax + b'],
    geometryRoadmap: ['Pythagore 3 mô hình CM', 'Thales & Đồng dạng', 'Hình chóp đều 3D & Tách Lập phương thành 3 Chóp'],
    olympiadHighlights: ['Tách bung 8 khối (a+b)³ & 3 khối (a³-b³) trong không gian 3D'],
  },
  {
    grade: 9,
    tier: 'middle',
    levelLabel: 'THCS',
    algebraRoadmap: ['Hệ phương trình Cramer', 'Phương trình bậc hai, Delta, Viète & Tương giao Parabol – Đường thẳng', 'BĐT AM-GM'],
    geometryRoadmap: ['Hệ thức lượng & Lượng giác', 'Góc nội tiếp & 4 Dấu hiệu Tứ giác nội tiếp thi vào 10', 'Trụ, Nón & Cầu'],
    olympiadHighlights: ['Cauchy-Schwarz R³, Engel/Titu, Phương tích & Định lý Ptolemy'],
  },
  {
    grade: 10,
    tier: 'high',
    levelLabel: 'THPT',
    algebraRoadmap: ['Hàm số tổng quát (Chẵn-Lẻ, Tịnh tiến)', 'Dấu tam thức & PT chứa căn – trị tuyệt đối', 'Quy hoạch tuyến tính, Tổ hợp & Nhị thức Newton'],
    geometryRoadmap: ['Vectơ phẳng (3 điểm, Trung điểm, Trọng tâm)', 'Cosin, Sin, Heron & Tích vô hướng', 'Ba đường Conic (Elip, Hypebol, Parabol)'],
    olympiadHighlights: ['Stars & Bars, Định lý Euler φ(n), CRT, Schur bậc 3, Ceva & Menelaus'],
  },
  {
    grade: 11,
    tier: 'high',
    levelLabel: 'THPT',
    algebraRoadmap: ['Đường tròn lượng giác & Cộng góc', 'Giới hạn Kẹp, Hàm liên tục & Bolzano–Cauchy', 'Mũ-Logarit, Đạo hàm & Quy tắc Cộng – Nhân Xác suất'],
    geometryRoadmap: ['Quan hệ Song song & Vuông góc Không gian', 'Định lý 3 đường vuông góc & Góc nhị diện', 'Khoảng cách 3 nét kẻ & Tỉ số thể tích Simson'],
    olympiadHighlights: ['BĐT Jensen, Định lý Wilson & LTE, Số Catalan, Euler đa diện V - E + F = 2'],
  },
  {
    grade: 12,
    tier: 'high',
    levelLabel: 'THPT',
    algebraRoadmap: ['Khảo sát 4 hàm số & Tích phân Riemann', 'Thống kê mẫu ghép nhóm (Q1-Q3, s²)', 'Bài toán Lãi kép – Trả góp & Số phức toàn tập', 'Xác suất Bayes'],
    geometryRoadmap: ['Tích có hướng Oxyz', 'Khoảng cách Điểm-Mặt phẳng & 2 đường chéo nhau', 'Mặt cầu cắt Mặt phẳng'],
    olympiadHighlights: ['STEM AI & ĐH: Chuỗi Taylor, Fourier/FFT, Tích phân kép Green–Stokes, Xích Markov, Tối ưu lồi KKT & Backprop'],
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
  ...COMPLETE_FOUNDATION_EXPANSION_LESSONS,
  ...COMPLETE_HIGH_AND_STEM_EXPANSION_LESSONS,
  ...applied.map(item=>item.lesson),
  ...curriculumAdditions,
  ...contestLessons,
  ...early, ...upperPrimary, ...middle, ...high,
  ...relationLessons,
  ...investigations,
].map((lesson):MathLessonItem=>{
  const model=focusSpec(lesson.id);
  if(!model||lesson.sandboxVariant===model.sandboxVariant)return lesson;
  return {...lesson,...model,sandboxHint:lesson.title,exampleModel:lesson};
}).sort((a, b) => a.grade - b.grade);
