/**
 * 6-Stage International Mathematical Olympiad (IMO) Self-Study Roadmap
 * Designed for kids & students to self-learn from Grade 1 visual intuition
 * all the way to IMO / EGMO / VMO / USAMO mastery inside Master Math 3D.
 * Strictly zero emojis.
 */

export interface ImoStudyCycleStep {
  stepNum: number;
  title: string;
  action: string;
}

export interface ImoRoadmapStage {
  id: string;
  stageNum: number;
  title: string;
  targetBadge: string;
  goal: string;
  studyMethod: string;
  dailyPace: string;
  milestoneLessonIds: string[];
}

export const IMO_SELF_STUDY_CYCLE: ImoStudyCycleStep[] = [
  {
    stepNum: 1,
    title: 'Chạm & Khám Phá 3D (5 phút)',
    action: 'Kéo các thanh trượt trên Sandbox 3D và xoay góc nhìn trước khi học thuộc để tự thấy quy luật bất biến.',
  },
  {
    stepNum: 2,
    title: 'Hiểu Ký Hiệu & Công Thức (5 phút)',
    action: 'Đọc bảng Ý nghĩa ký hiệu rồi bấm nút "Mô phỏng 3D" trên từng công thức biến thể trong Bảng công thức mở rộng.',
  },
  {
    stepNum: 3,
    title: 'Chạy Chứng Minh 3D (10 phút)',
    action: 'Chuyển sang tab "Chứng Minh", bấm "Chạy Chứng Minh 3D", sau đó tự gấp/tách mô hình và giảng lại bằng lời của mình.',
  },
  {
    stepNum: 4,
    title: 'Tự Giải Ví Dụ & Đánh Dấu (10 phút)',
    action: 'Che đáp án ở tab "Ví Dụ", tự nháp lời giải rồi bấm "Xem Trên 3D" đối chiếu và tích "Đã Hiểu" để mở cột mốc tiếp theo.',
  },
];

export const IMO_ROADMAP_STAGES: ImoRoadmapStage[] = [
  {
    id: 'stage-1-intuition',
    stageNum: 1,
    title: 'Giai đoạn 1: Khơi Nguồn Tư Duy Trực Quan',
    targetBadge: 'Lớp 1–5 · Kangaroo / SASMO',
    goal: 'Hình thành trực giác không gian, số học hình khối, cắt ghép diện tích và bước đầu làm quen chứng minh phản chứng (Dirichlet).',
    studyMethod: 'Luôn kéo thanh trượt tách/ghép 3D trước; hỏi trẻ "Vì sao diện tích không đổi khi cắt ghép?" và dùng nút Vịt AI Giảng để nghe giải thích.',
    dailyPace: '20–30 phút/ngày · 2 cột mốc/tuần',
    milestoneLessonIds: [
      'g1-alg-add-sub',
      'g3-alg-gauss',
      'g4-alg-dirichlet',
      'g4-geo-parallelogram-rhombus',
      'g5-geo-triangle-area',
      'g5-geo-circle',
      'g5-geo-box-3d',
      'g6-alg-euclid-gcd',
    ],
  },
  {
    id: 'stage-2-foundations',
    stageNum: 2,
    title: 'Giai đoạn 2: Nền Tảng Biến Đổi & Chứng Minh Sơ Cấp',
    targetBadge: 'Lớp 6–8 · IMAS / IJMO',
    goal: 'Làm chủ chia hết, đồng dư modulo, trọn bộ 7 hằng đẳng thức 2D/3D, định lý Pythagore, Thales và đường thẳng Euler O-G-H.',
    studyMethod: 'Chạy từng bước trong tab Chứng Minh 3D; tự kiểm chứng tách 8 khối (a+b)³ và ghép 3 góc tam giác 180°.',
    dailyPace: '30–45 phút/ngày · 2 cột mốc/tuần',
    milestoneLessonIds: [
      'g6-alg-venn-inc-exc',
      'g6-alg-fermat-mod',
      'g7-geo-tri-angles',
      'g7-geo-euler-line',
      'g8-alg-sq-id',
      'g8-alg-cube-id',
      'g8-geo-pythagoras',
      'g8-geo-thales',
    ],
  },
  {
    id: 'stage-3-specialized',
    stageNum: 3,
    title: 'Giai đoạn 3: Bản Lề Thi Chuyên Toán & HSG Tỉnh',
    targetBadge: 'Lớp 9 · Chuyên Toán',
    goal: 'Thành thạo phương trình bậc 2 & Viète, bất đẳng thức AM-GM / Cauchy-Schwarz, góc nội tiếp, phương tích và định lý Ptolemy.',
    studyMethod: 'Bấm "Mô phỏng 3D" cho toàn bộ công thức mở rộng trong mỗi bài; kiểm tra điểm dấu bằng trên bề mặt 3D của AM-GM và Cauchy.',
    dailyPace: '45–60 phút/ngày · 2 cột mốc/tuần',
    milestoneLessonIds: [
      'g9-alg-quadratic',
      'g9-alg-amgm',
      'g9-alg-cauchy-schwarz',
      'g9-geo-inscribed',
      'g9-geo-power-point',
      'g9-geo-ptolemy',
      'g9-geo-circle-complete',
      'g9-geo-cone-cyl',
    ],
  },
  {
    id: 'stage-4-pre-national',
    stageNum: 4,
    title: 'Giai đoạn 4: Tăng Tốc 4 Trụ Cột Tiền Đội Tuyển',
    targetBadge: 'Lớp 10–11 · Tiền VMO',
    goal: 'Xây nền vững chắc cả 4 mảng thi Olympic: Lượng giác & Hình học Ceva-Menelaus, Nhị thức & Tổ hợp Stars-Bars, Đạo hàm & Nguyên hàm.',
    studyMethod: 'Học xen kẽ Hình học và Đại số-Giải tích; dùng chế độ Chồng khít sóng 3D để kiểm chứng toàn bộ các hằng đẳng thức lượng giác.',
    dailyPace: '60 phút/ngày · 2–3 cột mốc/tuần',
    milestoneLessonIds: [
      'g10-geo-heron-cosine',
      'g10-geo-ceva-menelaus',
      'g10-alg-binomial',
      'g10-alg-stars-bars',
      'g11-trig-identities-basic',
      'g11-trig-sum-diff',
      'g11-calc-derivative-rules',
      'g12-calc-antiderivative-table',
    ],
  },
  {
    id: 'stage-5-national-team',
    stageNum: 5,
    title: 'Giai đoạn 5: Chuyên Sâu Đội Tuyển Quốc Gia',
    targetBadge: 'VMO / USAMO / EGMO',
    goal: 'Sở hữu các công cụ giải toán Olympic tiêu chuẩn: Phép Nghịch đảo, Đường tròn 9 điểm Feuerbach, Tâm đẳng phương, Simson, Hölder-Muirhead, Schur p-q-r, LTE và CRT.',
    studyMethod: 'Tự vẽ lại cấu hình hình học trên giấy sau khi xoay mô hình 3D; luyện nhận diện dấu hiệu dùng LTE, CRT hay chuẩn hóa Schur.',
    dailyPace: '90 phút/ngày · 1–2 cột mốc/tuần',
    milestoneLessonIds: [
      'imo-geo-inversion',
      'imo-geo-nine-point-feuerbach',
      'imo-geo-radical-axis-center',
      'imo-geo-simson-miquel',
      'imo-alg-holder-minkowski-muirhead',
      'imo-alg-schur-sos-pqr',
      'imo-nt-lte-orders',
      'imo-nt-crt-euler-wilson',
    ],
  },
  {
    id: 'stage-6-imo-gold',
    stageNum: 6,
    title: 'Giai đoạn 6: Đỉnh Cao Olympic Quốc Tế (IMO)',
    targetBadge: 'IMO / Shortlist / Putnam',
    goal: 'Chinh phục các chuyên đề phân loại huy chương IMO: Hàng điểm điều hòa & Pascal-Brokard, Đường đối trung, Đa thức & Căn đơn vị, Phương trình hàm, Luật thuận nghịch Gauss, Pell & Bước nhảy Viète, Ramsey-Turán và Hàm sinh Catalan.',
    studyMethod: 'Luyện kết hợp liên môn (Số phức + Hình học, Đa thức + Số học, Đồ thị + Tổ hợp); tự giải các bài IMO mẫu rồi đối chiếu trên Sandbox 3D.',
    dailyPace: '2 giờ/ngày · 1 cột mốc chuyên sâu/tuần',
    milestoneLessonIds: [
      'imo-geo-harmonic-pole-polar',
      'imo-geo-symmedian-isogonal',
      'imo-alg-polynomials-roots-unity',
      'imo-alg-functional-equations',
      'imo-nt-quadratic-reciprocity',
      'imo-nt-pell-vieta-jumping',
      'imo-comb-graph-ramsey-turan',
      'imo-comb-generating-invariants',
    ],
  },
];

export type MathRoadmapTrackId = 'imo' | 'thptqg' | 'stem_ai';

export interface MathRoadmapTrackSpec {
  id: MathRoadmapTrackId;
  label: string;
  headline: string;
  subtitle: string;
  stages: ImoRoadmapStage[];
}

export const THPTQG_ROADMAP_STAGES: ImoRoadmapStage[] = [
  {
    id: 'thpt-stage-1-functions',
    stageNum: 1,
    title: 'Giai đoạn 1: Hàm số, Cực trị & 4 Đồ thị Trọng tâm',
    targetBadge: 'Mục tiêu 7–8+ · Nền tảng Giải tích',
    goal: 'Làm chủ đạo hàm, cực trị, tiệm cận, 4 dạng đồ thị cốt lõi THPT QG và toàn bộ kỹ thuật PT/BPT Mũ – Logarit.',
    studyMethod: 'Chuyển đổi trực tiếp 4 chế độ đồ thị trên Sandbox 2D và đọc kỹ thẻ Bẫy lỗi sai thường gặp của từng chuyên đề.',
    dailyPace: '45 phút/ngày · 2 chuyên đề/tuần',
    milestoneLessonIds: [
      'g11-calc-derivative-rules',
      'g12-calc-extrema-asymptote',
      'g12-calc-function-graphs-complete',
      'g11-alg-exp-log',
      'g12-alg-exp-log-advanced',
      'g11-trig-equations',
    ],
  },
  {
    id: 'thpt-stage-2-integrals',
    stageNum: 2,
    title: 'Giai đoạn 2: Nguyên hàm, Tích phân & Số phức',
    targetBadge: 'Mục tiêu 8.5+ · Giải tích 12',
    goal: 'Thành thạo bảng 20 nguyên hàm, đổi biến – từng phần, ứng dụng diện tích/thể tích tròn xoay và quỹ tích số phức.',
    studyMethod: 'Mở Chứng minh đạo hàm ngược cho từng công thức trong bảng nguyên hàm; xoay vật thể tròn xoay 3D để không nhầm công thức.',
    dailyPace: '45–60 phút/ngày · 2 chuyên đề/tuần',
    milestoneLessonIds: [
      'g12-calc-antiderivative-table',
      'g12-calc-integration-methods',
      'g12-calc-area-volume-arc',
      'g12-alg-revolution',
      'g12-alg-de-moivre',
      'g11-alg-sum-powers-visual',
    ],
  },
  {
    id: 'thpt-stage-3-space3d',
    stageNum: 3,
    title: 'Giai đoạn 3: Không gian Cổ điển, Mặt cầu & Hệ Oxyz',
    targetBadge: 'Mục tiêu 9+ · Hình học 3D',
    goal: 'Làm chủ quy tắc 3 nét kẻ khoảng cách, góc nhị diện, tỉ số thể tích Simson, mặt cầu ngoại tiếp và trọn bộ 20 công thức Oxyz.',
    studyMethod: 'Xoay mô hình 3D 3 nét kẻ AE→SE→AH và Nguyên lý Cavalieri hình cầu để nhìn thấu cấu trúc vuông góc không gian.',
    dailyPace: '60 phút/ngày · 2 chuyên đề/tuần',
    milestoneLessonIds: [
      'g11-geo-solids-complete',
      'g11-geo-space-dist-classic',
      'g11-geo-circumscribed-spheres',
      'g12-geo-sphere-cavalieri',
      'g12-geo-oxyz-complete',
      'g12-geo-cross-product',
    ],
  },
  {
    id: 'thpt-stage-4-prob-opt',
    stageNum: 4,
    title: 'Giai đoạn 4: Tổ hợp, Xác suất, Thống kê & Tối ưu thực tế',
    targetBadge: 'Mục tiêu 9.5–10 · Vận dụng cao',
    goal: 'Chắc điểm các câu thực tế chương trình mới: Quy hoạch tuyến tính, Thống kê mô tả, Xác suất Bayes, Conic Oxy và BĐT thực chiến.',
    studyMethod: 'Luyện trực tiếp Kho Đề 60 câu có bấm giờ & chấm điểm tự động; rà soát tất cả bẫy dấu bằng và điều kiện xác định.',
    dailyPace: '60 phút/ngày · Tổng ôn đề thi',
    milestoneLessonIds: [
      'g10-alg-linear-prog',
      'g10-alg-statistics-descriptive',
      'g10-alg-comb',
      'g12-alg-bayes',
      'g10-geo-oxy-conics-complete',
      'g9-alg-amgm',
    ],
  },
];

export const STEM_AI_ROADMAP_STAGES: ImoRoadmapStage[] = [
  {
    id: 'stem-stage-1-linalg',
    stageNum: 1,
    title: 'Giai đoạn 1: Đại số Tuyến tính & Hình học Vectơ',
    targetBadge: 'Nền tảng ML / Đồ họa 3D',
    goal: 'Hiểu sâu không gian vectơ, tích vô hướng – có hướng, định thức diện tích, Trị riêng – Vectơ riêng, Chéo hóa và SVD.',
    studyMethod: 'Xoay vectơ thử v trên mô phỏng Eigenvector 2D để thấy trực quan phép biến đổi tuyến tính kéo giãn dọc trục riêng.',
    dailyPace: '45 phút/ngày',
    milestoneLessonIds: [
      'g9-alg-cramer',
      'g10-geo-dot-product',
      'g12-geo-cross-product',
      'stem-linalg-eigen-svd',
      'g10-alg-linear-prog',
    ],
  },
  {
    id: 'stem-stage-2-multivar',
    stageNum: 2,
    title: 'Giai đoạn 2: Giải tích Đa biến & Tối ưu Huấn luyện AI',
    targetBadge: 'Backprop & Optimization',
    goal: 'Làm chủ đạo hàm, quy tắc dây chuyền đa biến, vectơ Gradient ∇f, Ma trận Hessian, Nhân tử Lagrange và thuật toán Gradient Descent.',
    studyMethod: 'Chỉnh tốc độ học η trên mô phỏng Gradient Descent 3D để tự chứng kiến vùng hội tụ η < 2/L và vùng dao động phân kỳ.',
    dailyPace: '45–60 phút/ngày',
    milestoneLessonIds: [
      'g11-alg-derivative',
      'g11-calc-derivative-rules',
      'g12-alg-ftc-newton-leibniz',
      'g11-alg-jensen',
      'stem-calc-multivar-grad',
    ],
  },
  {
    id: 'stem-stage-3-prob-info',
    stageNum: 3,
    title: 'Giai đoạn 3: Xác suất Thống kê & Lý thuyết Thông tin',
    targetBadge: 'Data Science & LLM Loss',
    goal: 'Nắm vững Định lý Bayes, Thống kê mô tả, Phân phối Chuẩn/CLT, Entropy Shannon, Cross-Entropy và Phân kỳ KL.',
    studyMethod: 'Quan sát đường cong Entropy H_b(p) đạt đỉnh 1 bit tại p = 0.5 và kiểm chứng chứng minh D_KL(p||q) ≥ 0 qua BĐT ln x ≤ x - 1.',
    dailyPace: '45 phút/ngày',
    milestoneLessonIds: [
      'g10-alg-statistics-descriptive',
      'g12-alg-bayes',
      'stem-prob-info-theory',
      'g12-alg-exp-log-advanced',
      'g11-alg-sum-powers-visual',
    ],
  },
  {
    id: 'stem-stage-4-signals',
    stageNum: 4,
    title: 'Giai đoạn 4: Chuỗi số, Hàm Hyperbolic, Số phức & Fourier',
    targetBadge: 'Signal Processing & Physics',
    goal: 'Hiểu bản chất hàm Hyperbolic (tanh/sigmoid trong Neural Nets), công thức Euler e^(iθ), chuỗi Taylor/Maclaurin và chuỗi Fourier Epicycle.',
    studyMethod: 'Chạy mô phỏng chuỗi Fourier Epicycle để xem tổng các vòng tròn quay tạo ra sóng vuông và kết nối trực tiếp sang biến đổi FFT.',
    dailyPace: '60 phút/ngày',
    milestoneLessonIds: [
      'g12-alg-de-moivre',
      'g11-calc-limits-table',
      'g12-alg-hyperbolic-series',
      'g12-geo-sphere-cavalieri',
      'imo-nt-fibonacci-fermat',
    ],
  },
];

export const MATH_ROADMAP_TRACKS: Record<MathRoadmapTrackId, MathRoadmapTrackSpec> = {
  imo: {
    id: 'imo',
    label: 'Lộ trình IMO',
    headline: 'LỘ TRÌNH TỰ HỌC ĐÀO TẠO OLYMPIC QUỐC TẾ (IMO)',
    subtitle: '6 giai đoạn từ Lớp 1 đến Huy chương IMO / VMO / Putnam',
    stages: IMO_ROADMAP_STAGES,
  },
  thptqg: {
    id: 'thptqg',
    label: 'Ôn thi THPT QG 9+',
    headline: 'LỘ TRÌNH ÔN THI THPT QUỐC GIA MỤC TIÊU 9+ ĐIỂM',
    subtitle: '4 giai đoạn trọng tâm: Đồ thị, Mũ–Log, Tích phân, Không gian 3D & Thực tế',
    stages: THPTQG_ROADMAP_STAGES,
  },
  stem_ai: {
    id: 'stem_ai',
    label: 'Toán STEM & AI',
    headline: 'LỘ TRÌNH TOÁN HỌC NỀN TẢNG CHO KHOA HỌC DỮ LIỆU & AI',
    subtitle: '4 giai đoạn: Đại số Tuyến tính, Gradient Descent, Entropy/KL & Chuỗi Fourier',
    stages: STEM_AI_ROADMAP_STAGES,
  },
};

export function getRoadmapTrackMilestoneIds(trackId: MathRoadmapTrackId): string[] {
  const track = MATH_ROADMAP_TRACKS[trackId] || MATH_ROADMAP_TRACKS.imo;
  const out: string[] = [];
  for (const st of track.stages) {
    for (const id of st.milestoneLessonIds) {
      if (!out.includes(id)) out.push(id);
    }
  }
  return out;
}

export function getAllImoMilestoneIds(): string[] {
  return getRoadmapTrackMilestoneIds('imo');
}
