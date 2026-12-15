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

export function getAllImoMilestoneIds(): string[] {
  const out: string[] = [];
  for (const st of IMO_ROADMAP_STAGES) {
    for (const id of st.milestoneLessonIds) {
      if (!out.includes(id)) out.push(id);
    }
  }
  return out;
}
